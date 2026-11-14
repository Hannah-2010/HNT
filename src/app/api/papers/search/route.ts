import type { NextRequest } from "next/server";
import { apiUser, json, unauthorized } from "@/lib/session";

interface Item {
  title?: string[];
  DOI?: string;
  URL?: string;
  type?: string;
  author?: { given?: string; family?: string; ORCID?: string; affiliation?: { name?: string }[] }[];
  "container-title"?: string[];
  ISSN?: string[];
  issued?: { "date-parts"?: number[][] };
}

const HEADERS = { "User-Agent": "HCMUTE-ScientificCV/1.0 (mailto:admin@hcmute.edu.vn)" };
const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Email → ORCID công khai (chỉ khi tác giả công khai email trên ORCID). */
async function orcidByEmail(email: string): Promise<string | null> {
  try {
    const r = await fetch(
      `https://pub.orcid.org/v3.0/expanded-search/?q=${encodeURIComponent(`email:"${email}"`)}&rows=3`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) },
    );
    if (!r.ok) return null;
    const d = (await r.json()) as { "expanded-result"?: { "orcid-id": string }[] | null };
    return d["expanded-result"]?.[0]?.["orcid-id"] ?? null;
  } catch {
    return null;
  }
}

/**
 * Tìm công bố trên Crossref theo: tên bài/DOI, tên tác giả, đơn vị công tác (affiliation), email tác giả
 * (qua ORCID công khai) hoặc ORCID. Trả danh sách để người dùng chọn (có thể nhiều bài trùng tên).
 */
export async function GET(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const p = req.nextUrl.searchParams;
  const q = p.get("q")?.trim() ?? "";
  const author = p.get("author")?.trim() ?? "";
  const affiliation = p.get("affiliation")?.trim() ?? "";
  const email = p.get("email")?.trim() ?? "";
  let orcid = (p.get("orcid")?.trim() ?? "").replace(/^https?:\/\/orcid\.org\//i, "");

  if (email && !EMAIL_RE.test(email)) return json({ error: "Email tác giả không hợp lệ" }, 400);
  if (orcid && !ORCID_RE.test(orcid)) return json({ error: "ORCID không hợp lệ (dạng 0000-0000-0000-0000)" }, 400);
  if (q.length < 3 && author.length < 3 && affiliation.length < 3 && !email && !orcid) {
    return json({ error: "Nhập ít nhất một tiêu chí (từ 3 ký tự): tên bài/DOI, tác giả, đơn vị, email hoặc ORCID" }, 400);
  }

  const note: string[] = [];
  if (email && !orcid) {
    const found = await orcidByEmail(email);
    if (found) {
      orcid = found;
      note.push(`Email khớp ORCID công khai ${found}.`);
    } else {
      note.push("Không tìm thấy ORCID công khai gắn với email này (tác giả chưa công khai email trên ORCID) — hãy thử tên tác giả.");
      if (q.length < 3 && author.length < 3 && affiliation.length < 3) return json({ results: [], note: note.join(" ") });
    }
  }

  const doi = q.match(/10\.\d{4,9}\/[^\s"<>]+/)?.[0]?.replace(/[.,;)]+$/, "");
  try {
    let items: Item[] = [];
    if (doi) {
      const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: HEADERS });
      if (r.ok) items = [((await r.json()) as { message: Item }).message];
    } else {
      const u = new URL("https://api.crossref.org/works");
      u.searchParams.set("rows", "20");
      u.searchParams.set("select", "title,DOI,URL,type,author,container-title,ISSN,issued");
      if (q.length >= 3) u.searchParams.set("query.bibliographic", q);
      if (author.length >= 3) u.searchParams.set("query.author", author);
      if (affiliation.length >= 3) u.searchParams.set("query.affiliation", affiliation);
      if (orcid) u.searchParams.set("filter", `orcid:${orcid}`);
      if (q.length < 3) {
        u.searchParams.set("sort", "issued");
        u.searchParams.set("order", "desc");
      }
      const r = await fetch(u, { headers: HEADERS });
      if (r.ok) items = ((await r.json()) as { message: { items: Item[] } }).message.items;
    }
    return json({
      note: note.join(" "),
      results: items.map((i) => ({
        title: i.title?.[0] ?? "(không có tiêu đề)",
        doi: i.DOI ?? "",
        url: i.URL ?? (i.DOI ? `https://doi.org/${i.DOI}` : ""),
        type: i.type ?? "",
        venue: i["container-title"]?.[0] ?? "",
        issn: i.ISSN?.[0] ?? "",
        year: String(i.issued?.["date-parts"]?.[0]?.[0] ?? ""),
        month: String(i.issued?.["date-parts"]?.[0]?.[1] ?? ""),
        authors: (i.author ?? []).map((a) => `${a.given ?? ""} ${a.family ?? ""}`.trim()).filter(Boolean).join(", "),
        affiliations: [...new Set((i.author ?? []).flatMap((a) => (a.affiliation ?? []).map((x) => x.name ?? "")).filter(Boolean))].slice(0, 2).join("; "),
      })),
    });
  } catch {
    return json({ error: "Không kết nối được dịch vụ tìm kiếm (Crossref)" }, 502);
  }
}
