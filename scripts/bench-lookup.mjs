// Đo thời gian tra cứu Q (SJR) qua API với độ trễ mạng giả lập (MOCK_DELAY_MS ở mock Supabase và mock R2).
// Cần: mock Supabase sạch, mock R2, app (nên chạy bản production: pnpm build; pnpm start) với biến R2_* trỏ mock.
// Dùng: node scripts/bench-lookup.mjs [url]
import { chromium } from "playwright";
import { buildShards } from "../src/lib/sjr-parse.ts";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
await page.goto(`${base}/login`);
await page.fill('input[name="name"]', "Bench");
await page.fill('input[name="email"]', "thaitrungnho270306@gmail.com");
await page.click('button:has-text("Vào bằng tài khoản thử")');
await page.waitForLoadState("networkidle");
const api = (m, u, data) => page.request.fetch(`${base}${u}`, { method: m, data });

// Dữ liệu mẫu cỡ thật: 32.000 tạp chí, ISSN giả nhưng đúng dạng
const N = 32000;
const pad = (n) => String(n).padStart(7, "0");
const journals = Array.from({ length: N }, (_, i) => ({
  title: `Benchmark Journal Number ${i}`,
  issn: [pad(10000000 + i * 3).slice(0, 7) + "X", pad(20000000 + i * 3).slice(0, 7) + "X"],
  sjr: 1, best: "Q2", categories: [{ name: "Cat A", q: "Q2" }, { name: "Cat B", q: "Q3" }], areas: ["A"],
}));
const year = 2024;
const shards = buildShards(year, journals);
const names = Object.keys(shards);
console.log(`Dữ liệu mẫu: ${N} tạp chí → ${names.length} tệp, ${(Object.values(shards).reduce((a, s) => a + s.length, 0) / 1048576).toFixed(1)} MB`);
for (let i = 0; i < names.length; i += 200) {
  const batch = names.slice(i, i + 200);
  const r = await (await api("POST", "/api/admin/sjr/upload-urls", { year, files: batch.map((n) => ({ name: n, size: Buffer.byteLength(shards[n]) })) })).json();
  await Promise.all(batch.map((n) => fetch(r.urls[n], { method: "PUT", headers: { "Content-Type": "application/json" }, body: shards[n] })));
}
console.log("Chốt năm:", (await api("POST", "/api/admin/sjr", { year, done: true, total: N })).status());

const time = async (qs) => {
  const t = performance.now();
  const r = await api("GET", `/api/sjr/lookup?${qs}`);
  const d = await r.json();
  return { ms: performance.now() - t, found: d.found };
};
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
await time("issn=00000001"); // làm nóng đường dẫn mã (không đụng tệp của các phép đo dưới)

const cold = [];
for (let i = 0; i < 12; i++) cold.push(await time(`issn=${pad(10000000 + (100 + i * 977) * 3).slice(0, 7)}X&title=Benchmark+Journal+Number+${100 + i * 977}&year=2024`));
const coldTitle = [];
for (let i = 0; i < 8; i++) coldTitle.push(await time(`title=Benchmark+Journal+Number+${20000 + i * 531}&year=2024`));
const warm = [];
for (let i = 0; i < 8; i++) warm.push(await time(`issn=${pad(10000000 + 100 * 3).slice(0, 7)}X&year=2024`));
console.log(`ISSN+tên (tệp chưa nhớ): trung vị ${med(cold.map((x) => x.ms)).toFixed(0)} ms, tìm thấy ${cold.filter((x) => x.found).length}/${cold.length}`);
console.log(`Chỉ tên (tệp chưa nhớ):  trung vị ${med(coldTitle.map((x) => x.ms)).toFixed(0)} ms, tìm thấy ${coldTitle.filter((x) => x.found).length}/${coldTitle.length}`);
console.log(`Lần tra lặp lại (đã nhớ): trung vị ${med(warm.map((x) => x.ms)).toFixed(0)} ms`);
await browser.close();
