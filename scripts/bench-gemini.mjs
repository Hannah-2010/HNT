// Đo tốc độ các model Gemini với cùng một CV mẫu. Dùng: node scripts/bench-gemini.mjs
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const key = env.GEMINI_API_KEY;
const cv = `LÝ LỊCH KHOA HỌC
Họ và tên: Trần Thị Mai Anh   Giới tính: Nữ
Ngày, tháng, năm sinh: 05/11/1988  Nơi sinh: Đà Nẵng
Quê quán: Quảng Nam  Dân tộc: Kinh
Chức vụ: Giảng viên chính
Đơn vị công tác: Khoa Công nghệ Thông tin, Trường ĐH Công nghệ Kỹ thuật TP.HCM
E-mail: maianh@hcmute.edu.vn
II. QUÁ TRÌNH ĐÀO TẠO: Tiến sĩ chuyên ngành Khoa học máy tính, năm 2018, ĐH Quốc gia, tên luận án: Mô hình học sâu.
III. CÔNG TÁC: 2012-nay, Trường ĐH Công nghệ Kỹ thuật TP.HCM, Giảng viên.
IV. Công trình: "Nhận dạng chữ viết tay tiếng Việt", Tạp chí KH, 2024.`;
const system = 'Bóc tách lý lịch khoa học, trả về DUY NHẤT JSON {"basic":{"fullName":"","gender":"","birthDate":"YYYY-MM-DD"},"degrees":[{"level":"tien-si|thac-si|dai-hoc","major":"","year":""}],"work":[],"publications":[{"title":"","year":""}]}';

const configs = [
  ["gemini-flash-latest", undefined],
  ["gemini-flash-latest", { thinkingBudget: 0 }],
  ["gemini-flash-lite-latest", undefined],
  ["gemini-flash-lite-latest", { thinkingBudget: 0 }],
];
for (const [model, thinking] of configs) {
  const t0 = Date.now();
  const generationConfig = { maxOutputTokens: 2000, temperature: 0.2, ...(thinking ? { thinkingConfig: thinking } : {}) };
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: cv }] }], generationConfig }),
      signal: AbortSignal.timeout(120000),
    });
    const body = await r.text();
    const ok = r.ok && body.includes("Mai Anh");
    console.log(`${model} ${thinking ? "(thinking=0)" : "(mặc định)  "} → HTTP ${r.status}, ${((Date.now() - t0) / 1000).toFixed(1)}s, đúng nội dung: ${ok}${r.ok ? "" : " " + body.slice(0, 120).replace(/\s+/g, " ")}`);
  } catch (e) {
    console.log(`${model} ${thinking ? "(thinking=0)" : ""} → lỗi ${e.message}`);
  }
}
