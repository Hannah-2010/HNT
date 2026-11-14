// Đo thời gian chuyển thẻ (tab) ở thanh bên và số yêu cầu gửi lên máy chủ mỗi lần đổi.
// Cần: mock Supabase (nên đặt MOCK_DELAY_MS=80), app chạy bản production, ALLOW_DEMO_LOGIN=1. Dùng: node scripts/bench-tabs.mjs [url]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3000";
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1366, height: 800 } })).newPage();
await p.goto(`${base}/login`);
await p.fill('input[name="name"]', "Bench"); await p.fill('input[name="email"]', "bench.tabs@hcmute.edu.vn");
await p.click('button:has-text("Vào bằng tài khoản thử")'); await p.waitForLoadState("networkidle");
await p.goto(`${base}/ho-so?tab=basic`); await p.waitForLoadState("networkidle"); await p.waitForTimeout(800);
let reqs = 0;
p.on("request", (r) => { if (r.url().includes("_rsc=") || r.headers()["rsc"]) reqs++; });
const tabs = [["Đào tạo", "Quá trình đào tạo"], ["Công tác", "Quá trình công tác"], ["Đề tài", "Đề tài tham gia"], ["Công bố khoa học", "Công bố khoa học"], ["Giải thưởng", "Giải thưởng"], ["Thông tin cơ bản", "Thông tin cơ bản"]];
const times = [];
for (const [link, heading] of tabs) {
  const t = performance.now();
  await p.click(`aside a:has-text("${link}")`);
  await p.waitForSelector(`h2:text-is("${heading}")`);
  times.push(performance.now() - t);
  await p.waitForTimeout(400);
}
const med = [...times].sort((a, c) => a - c)[Math.floor(times.length / 2)];
console.log(`đổi thẻ hồ sơ: trung vị ${med.toFixed(0)} ms (từng lần: ${times.map((x) => x.toFixed(0)).join(", ")}) | yêu cầu RSC tới máy chủ: ${reqs} trong ${tabs.length} lần đổi`);
await b.close();
