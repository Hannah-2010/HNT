// Kiểm thử giao diện trang Hỗ trợ: node scripts/test-chat-ui.mjs [url]
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto(`${base}/login`);
await page.fill('input[name="name"]', "Chat UI");
await page.fill('input[name="email"]', "gv.chat@hcmute.edu.vn");
await page.click('button:has-text("Vào bằng tài khoản thử")');
await page.waitForLoadState("networkidle");
// tài khoản mới ở trạng thái chờ duyệt → duyệt bằng admin
const adm = await (await browser.newContext()).newPage();
await adm.goto(`${base}/login`);
await adm.fill('input[name="name"]', "Admin");
await adm.fill('input[name="email"]', "thaitrungnho270306@gmail.com");
await adm.click('button:has-text("Vào bằng tài khoản thử")');
await adm.waitForLoadState("networkidle");
const rows = (await (await adm.request.get(`${base}/api/admin/users`)).json()).rows;
const u = rows.find((r) => r.email === "gv.chat@hcmute.edu.vn");
await adm.request.patch(`${base}/api/admin/users`, { data: { id: u.id, status: "approved" } });

await page.goto(`${base}/ho-tro`);
await page.waitForSelector('input[aria-label="Câu hỏi"]');
const results = [];
const check = (n, c) => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"}  ${n}`); };

await page.click('button:has-text("Cách đính kèm file PDF cho bài báo?")');
await page.waitForSelector("text=Đang soạn câu trả lời", { state: "detached", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(500);
const text = await page.locator("main").innerText();
check("Câu hỏi gợi ý được gửi và có trả lời về file PDF", /PDF/.test(text) && /Công bố/.test(text));
await page.fill('input[aria-label="Câu hỏi"]', "tại sao CCCD của tôi báo đỏ");
await page.press('input[aria-label="Câu hỏi"]', "Enter");
await page.waitForTimeout(2500);
check("Gõ câu hỏi tự do và nhận trả lời về CCCD 12 số", /12/.test(await page.locator("main").innerText()));
await page.screenshot({ path: "docs/screenshots/15-support.png", fullPage: true });
await page.click('button:has-text("Cuộc trò chuyện mới")');
check("Nút cuộc trò chuyện mới xoá hội thoại", (await page.locator("main").innerText()).includes("Xin chào!") && !(await page.locator("main").innerText()).includes("12 chữ số"));
await browser.close();
const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad}/${results.length} đạt`);
process.exit(bad ? 1 : 0);
