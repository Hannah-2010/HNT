// Máy chủ giả lập Gemini generateContent để kiểm thử đường đi AI (không cần khoá thật).
import http from "node:http";

const port = Number(process.argv[2] ?? 54322);
let last = null;
http
  .createServer(async (req, res) => {
    if (req.url === "/__last") return res.end(JSON.stringify(last));
    let body = "";
    for await (const c of req) body += c;
    const j = JSON.parse(body || "{}");
    last = {
      key: req.headers["x-goog-api-key"],
      path: req.url,
      hasPdf: JSON.stringify(j.contents ?? []).includes("application/pdf"),
      hasSystem: !!j.systemInstruction,
    };
    const reply = {
      basic: { fullName: "Trần Thị Mai Anh", gender: "Nữ", birthDate: "1988-11-05", faculty: "Khoa Công nghệ Thông tin" },
      degrees: [{ level: "tien-si", system: "Chính quy", major: "Khoa học máy tính", institution: "ĐH Quốc gia", country: "Việt Nam", year: "2018", thesis: "Mô hình học sâu" }],
      work: [{ from: "2012-09", to: "", unit: "HCMUTE", role: "Giảng viên", desc: "" }],
      publications: [{ kind: "journal", title: "Nghiên cứu mẫu", authors: "Mai Anh", venue: "Tạp chí KH", issn: "", doi: "", year: "2024", month: "3", note: "" }],
    };
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "```json\n" + JSON.stringify(reply) + "\n```" }] } }] }));
  })
  .listen(port, () => console.log(`mock gemini on :${port}`));
