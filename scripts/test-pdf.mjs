// Kiểm thử upload PDF: tạo PDF mẫu LLKH bằng Chromium rồi gửi tới /api/ai/parse.
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3000";
const html = `<html><body style="font-family:'Times New Roman';font-size:14px">
<h2>LÝ LỊCH KHOA HỌC</h2>
<p>Họ và tên: Trần Thị Mai Anh &nbsp;&nbsp; Giới tính: Nữ</p>
<p>Ngày, tháng, năm sinh: 05/11/1988 &nbsp;&nbsp; Nơi sinh: Đà Nẵng</p>
<p>Quê quán: Quảng Nam &nbsp;&nbsp; Dân tộc: Kinh</p>
<p>Chức vụ: Giảng viên chính</p>
<p>Đơn vị công tác: Khoa Công nghệ Thông tin, Trường ĐH Công nghệ Kỹ thuật TP.HCM</p>
<p>Điện thoại liên hệ: DĐ: 0903123456 &nbsp; E-mail: maianh@hcmute.edu.vn</p>
<p>Số CMND: 079188001234</p></body></html>`;

const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.setContent(html);
const pdf = await page.pdf({ format: "A4" });

await page.goto(`${base}/login`);
await page.fill('input[name="name"]', "Admin Test");
await page.fill('input[name="email"]', "thaitrungnho270306@gmail.com");
await page.click('button:has-text("Vào bằng tài khoản thử")');
await page.waitForLoadState("networkidle");

const t0 = Date.now();
const res = await page.request.post(`${base}/api/ai/parse`, {
  timeout: 170000,
  multipart: { file: { name: "llkh.pdf", mimeType: "application/pdf", buffer: pdf }, mode: "cv" },
});
const j = await res.json();
console.log("HTTP", res.status(), "mode:", j.mode, "mất", Math.round((Date.now() - t0) / 1000), "giây", j.note ?? "");
console.log(JSON.stringify(j.data?.basic ?? j, null, 1));

const bad = await page.request.post(`${base}/api/ai/parse`, {
  multipart: { file: { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") }, mode: "cv" },
});
console.log("PDF hỏng → HTTP", bad.status(), (await bad.json()).error);
await browser.close();
