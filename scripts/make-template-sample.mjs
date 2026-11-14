// Tạo hồ sơ giống mẫu (Bảo Hân Hoàng) và tải PDF/DOCX xuất ra để so sánh. Cần app đang chạy.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:3000";
const outDir = process.argv[3] ?? ".";
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
await page.goto(`${base}/login`);
await page.fill('input[name="name"]', "Bảo Hân Hoàng");
await page.fill('input[name="email"]', "baohanqt@gmail.com");
await page.click('button:has-text("Vào bằng tài khoản thử")');
await page.waitForLoadState("networkidle");
const cur = (await (await page.request.get(`${base}/api/profile`)).json()).profile;
const profile = { ...cur, basic: { ...cur.basic, fullName: "Bảo Hân Hoàng", gender: "Nữ", birthDate: "1970-01-01", ethnicity: "", workUnit: "", email: "baohanqt@gmail.com" } };
const r = await page.request.put(`${base}/api/profile`, { data: profile });
if (!r.ok()) throw new Error("PUT profile " + r.status() + " " + (await r.text()));
for (const fmt of ["pdf", "docx"]) {
  const res = await page.request.get(`${base}/api/export?format=${fmt}`);
  writeFileSync(`${outDir}/export.${fmt}`, await res.body());
  console.log(fmt, res.status());
}
await browser.close();
