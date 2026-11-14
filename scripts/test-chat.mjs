// Kiểm thử trợ lý hỗ trợ: node scripts/test-chat.mjs [url]
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(`${base}/login`);
await page.fill('input[name="name"]', "Chat Test");
await page.fill('input[name="email"]', "thaitrungnho270306@gmail.com");
await page.click('button:has-text("Vào bằng tài khoản thử")');
await page.waitForLoadState("networkidle");

const qs = [
  "Làm sao để xuất file Word?",
  "Tôi quên mật khẩu thì làm sao?",
  "Khi nào tôi chọn được học hàm Phó giáo sư?",
  "Số điện thoại bị báo đỏ là sao?",
  "hello",
];
const history = [];
for (const q of qs) {
  history.push({ role: "user", content: q });
  const t0 = Date.now();
  const r = await page.request.post(`${base}/api/chat`, { data: { messages: history }, timeout: 90000 });
  const j = await r.json();
  history.push({ role: "assistant", content: j.reply ?? "" });
  console.log(`\n[${r.status()}] (${((Date.now() - t0) / 1000).toFixed(1)}s) Q: ${q}\nA: ${(j.reply ?? JSON.stringify(j)).slice(0, 400)}`);
}
await browser.close();
