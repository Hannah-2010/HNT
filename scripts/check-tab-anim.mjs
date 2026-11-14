// Kiểm tra hiệu ứng xuất hiện khi đổi thẻ: lấy mẫu độ mờ của khung nội dung ngay sau khi bấm thẻ ở thanh bên.
// Dùng: node scripts/check-tab-anim.mjs [url]   (app production + ALLOW_DEMO_LOGIN=1)
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3000";
const b = await chromium.launch();
async function run(reduce) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: reduce ? "reduce" : "no-preference" });
  const p = await ctx.newPage();
  await p.goto(`${base}/login`);
  await p.fill('input[name="name"]', "Anim"); await p.fill('input[name="email"]', `anim${reduce ? "r" : "n"}@hcmute.edu.vn`);
  await p.click('button:has-text("Vào bằng tài khoản thử")'); await p.waitForLoadState("networkidle");
  await p.goto(`${base}/ho-so?tab=basic`); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1200);
  const out = [];
  for (const [link, heading] of [["Công tác", "Quá trình công tác"], ["Đề tài", "Đề tài tham gia"], ["Thông tin cơ bản", "Thông tin cơ bản"]]) {
    await p.evaluate(() => {
      window.__ops = [];
      const t0 = performance.now();
      const tick = () => {
        const h = [...document.querySelectorAll("#app-scroll h2")].pop();
        const box = h?.closest("div.transition-all");
        if (box) window.__ops.push([Math.round(performance.now() - t0), Number(getComputedStyle(box).opacity)]);
        if (performance.now() - t0 < 700) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await p.click(`aside a:has-text("${link}")`);
    await p.waitForSelector(`h2:text-is("${heading}")`);
    await p.waitForTimeout(800);
    const ops = await p.evaluate(() => window.__ops);
    const min = Math.min(...ops.map((o) => o[1]));
    out.push({ link, min, last: ops[ops.length - 1][1] });
  }
  await ctx.close();
  return out;
}
const normal = await run(false);
const reduced = await run(true);
console.log("Bình thường — độ mờ thấp nhất sau khi bấm (0 = trong suốt, hiệu ứng có chạy nếu < 0.9):");
for (const r of normal) console.log(`  ${r.link}: thấp nhất ${r.min.toFixed(2)}, cuối ${r.last}`);
console.log("Hệ điều hành bật 'giảm chuyển động' — hiệu ứng tắt có chủ đích:");
for (const r of reduced) console.log(`  ${r.link}: thấp nhất ${r.min.toFixed(2)}, cuối ${r.last}`);
await b.close();
const ok = normal.every((r) => r.min < 0.9 && r.last === 1) && reduced.every((r) => r.min === 1 && r.last === 1); // giảm chuyển động: luôn hiện ngay, không chớp
console.log(ok ? "ĐẠT" : "KHÔNG ĐẠT");
process.exit(ok ? 0 : 1);
