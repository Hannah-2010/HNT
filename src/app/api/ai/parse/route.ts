import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import type { NextRequest } from "next/server";
import { aiEnabled, claude, extractJson, type ChatMsg } from "@/lib/ai";
import { apiUser, json, unauthorized } from "@/lib/session";
import {
  COUNTRIES,
  ETHNICITIES,
  LANGUAGE_LEVELS,
  PROJECT_LEVELS,
  PROJECT_RANKS,
  PROJECT_ROLES,
  PROVINCES,
} from "@/lib/constants";

export const maxDuration = 60;

const CV_PROMPT = `Bạn là bộ bóc tách "Lý lịch khoa học" của giảng viên đại học Việt Nam.
Đọc tài liệu và trả về DUY NHẤT một JSON (không giải thích) theo cấu trúc:
{
 "basic": {"fullName","gender":"Nam|Nữ","birthDate":"YYYY-MM-DD","birthPlace","hometown","ethnicity","academicTitle":"|Phó giáo sư|Giáo sư","academicTitleYear","position","workUnit","faculty","department","address","phoneOffice","phoneHome","phoneMobile","fax","email","citizenId","citizenIssuedDate":"YYYY-MM-DD","citizenIssuedPlace"},
 "degrees": [{"level":"dai-hoc|thac-si|tien-si","system","major","institution","country","year","thesis"}],
 "languages": [{"language","level","note"}],
 "work": [{"from":"YYYY-MM","to":"YYYY-MM hoặc rỗng nếu hiện nay","unit","role","desc"}],
 "projects": [{"name","startYear","endYear","level","role","rank","budget","budgetUnit":"triệu VND"}],
 "publications": [{"kind":"journal|conference|book","title","authors","venue","issn","doi","year","month","note"}],
 "awards": [{"kind":"kh-cn|chuyen-giao","name","issuer","year","content"}]
}
Quy tắc: không bịa; trường không có thì để chuỗi rỗng hoặc mảng rỗng; năm là chuỗi 4 chữ số.
Tỉnh/thành ưu tiên một trong: ${PROVINCES.slice(0, 5).join(", ")}... (tên chuẩn Việt Nam). Quốc gia ví dụ: ${COUNTRIES.slice(0, 6).join(", ")}.
Cấp đề tài ưu tiên: ${PROJECT_LEVELS.join(" | ")}. Vai trò: ${PROJECT_ROLES.join(" | ")}. Xếp hạng: ${PROJECT_RANKS.join(" | ")}.
Dân tộc ví dụ: ${ETHNICITIES.slice(0, 5).join(", ")}. Mức ngoại ngữ: ${LANGUAGE_LEVELS.join(" | ")}.`;

const PAPER_PROMPT = `Từ nội dung bài báo/công trình khoa học, trả về DUY NHẤT một JSON:
{"kind":"journal|conference|book","title","authors":"các tác giả cách nhau dấu phẩy","venue":"tên tạp chí/hội thảo/nhà xuất bản","issn","doi","year","month","note":""}
Không bịa; trường không có để chuỗi rỗng.`;

function heuristic(text: string) {
  // Các nhãn trong mẫu LLKH; giá trị của một nhãn dừng ở nhãn kế tiếp hoặc hết dòng.
  const LABELS =
    "Họ và tên|Giới tính|Ngày, tháng, năm sinh|Ngày sinh|Nơi sinh|Quê quán|Dân tộc|Học vị cao nhất|Chức danh khoa học cao nhất|Năm bổ nhiệm|Chức vụ|Đơn vị công tác|Chỗ ở riêng|Điện thoại|CQ|NR|DĐ|Fax|E-?mail|Số CMND|Số CCCD|Ngày cấp|Nơi cấp";
  const pick = (label: string) => {
    const re = new RegExp(`(?:${label})[^:\\n]{0,60}:[\\s.…]*([^\\n]*?)\\s*(?=(?:${LABELS})\\b[^:\\n]{0,40}:|\\n|$)`, "i");
    const v = text.match(re)?.[1]?.replace(/[.…]{3,}/g, "").trim() ?? "";
    return v;
  };
  const dmy = (s: string) => {
    const m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
  };
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? "";
  const phone = text.match(/(?:\+?84|0)[\d .-]{8,12}\d/)?.[0]?.replace(/[ .-]/g, "") ?? "";
  const gender = pick("Giới tính");
  return {
    basic: {
      fullName: pick("Họ và tên"),
      gender: /nữ/i.test(gender) ? "Nữ" : /nam/i.test(gender) ? "Nam" : "",
      birthDate: dmy(pick("Ngày, tháng, năm sinh|Ngày sinh")),
      birthPlace: pick("Nơi sinh"),
      hometown: pick("Quê quán"),
      ethnicity: pick("Dân tộc"),
      position: pick("Chức vụ"),
      workUnit: pick("Đơn vị công tác"),
      address: pick("Chỗ ở riêng"),
      citizenId: pick("Số CMND|Số CCCD").replace(/\D/g, ""),
      email,
      phoneMobile: phone,
    },
    degrees: [],
    languages: [],
    work: [],
    projects: [],
    publications: [],
    awards: [],
  };
}

export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();

  const form = await req.formData();
  const file = form.get("file");
  const mode = form.get("mode") === "paper" ? "paper" : "cv";
  if (!(file instanceof File) || file.size === 0) return json({ error: "Chưa chọn file" }, 400);
  if (file.size > 15 * 1024 * 1024) return json({ error: "File vượt quá 15MB" }, 400);

  const name = file.name.toLowerCase();
  const isPdf = name.endsWith(".pdf") || file.type === "application/pdf";
  const isDocx = name.endsWith(".docx");
  if (!isPdf && !isDocx) return json({ error: "Chỉ hỗ trợ file PDF hoặc DOCX" }, 400);

  const buf = Buffer.from(await file.arrayBuffer());
  let text = "";
  if (isDocx) {
    try {
      text = (await mammoth.extractRawText({ buffer: buf })).value;
    } catch {
      return json({ error: "Không đọc được file DOCX (file có thể bị hỏng)" }, 422);
    }
  }

  /** Đọc chữ trong PDF/DOCX trên server rồi nhận diện theo nhãn (không dùng AI). */
  const basicResult = async (why: string) => {
    let t = text;
    if (isPdf) {
      try {
        const pdf = await getDocumentProxy(new Uint8Array(buf));
        t = (await extractText(pdf, { mergePages: true })).text;
      } catch {
        return json({ error: "Không đọc được file PDF (file có thể bị hỏng hoặc có mật khẩu)." }, 422);
      }
    }
    if (t.trim().length < 20) {
      return json({ error: "PDF không có lớp chữ (có thể là bản scan/ảnh). Hãy dùng file có thể bôi chọn chữ hoặc bật AI." }, 422);
    }
    if (mode === "paper") {
      const lines = t.split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 8);
      const doi = t.match(/10\.\d{4,9}\/[^\s"<>]+/)?.[0]?.replace(/[.,;)]+$/, "") ?? "";
      const issn = t.match(/\b\d{4}-\d{3}[\dXx]\b/)?.[0] ?? "";
      const year = t.match(/\b(19|20)\d{2}\b/)?.[0] ?? "";
      return json({
        mode: "basic",
        note: `${why}: chỉ nhận diện tiêu đề, DOI, ISSN, năm — hãy kiểm tra lại.`,
        data: { kind: "journal", title: lines[0] ?? "", authors: "", venue: "", issn, doi, year, month: "", note: "" },
      });
    }
    return json({
      mode: "basic",
      note: `${why}: chỉ nhận diện thông tin cá nhân — các mục khác hãy nhập tay hoặc thử lại sau.`,
      data: heuristic(t),
    });
  };

  if (!aiEnabled()) return basicResult("Chế độ cơ bản (chưa bật AI)");

  const content: ChatMsg["content"] = isPdf
    ? [
        { type: "document", source: { type: "base64", media_type: "application/pdf", data: buf.toString("base64") } },
        { type: "text", text: "Bóc tách tài liệu trên theo yêu cầu." },
      ]
    : `Nội dung tài liệu:\n\n${text.slice(0, 60000)}`;

  try {
    const out = await claude({
      system: mode === "paper" ? PAPER_PROMPT : CV_PROMPT,
      messages: [{ role: "user", content }],
      maxTokens: 8000,
    });
    return json({ mode: "ai", data: extractJson(out) });
  } catch {
    // AI quá tải/lỗi: không để người dùng kẹt, rơi về chế độ cơ bản.
    return basicResult("AI đang bận hoặc lỗi nên tạm dùng chế độ cơ bản");
  }
}
