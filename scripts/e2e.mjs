// Kiểm thử luồng chính: đăng nhập → khoá/mở khoá → nhập hồ sơ → ràng buộc → xuất docx.
// Cần app đang chạy (pnpm start / pnpm dev). Dùng: node scripts/e2e.mjs [url]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = "docs/screenshots";
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, cond, extra = "") => {
  results.push({ name, pass: !!cond });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
};

const browser = await chromium.launch();
const mk = () => browser.newContext({ viewport: { width: 1440, height: 900 } });

async function login(page, email, name) {
  await page.goto(`${base}/login`);
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="email"]', email);
  await page.click('button:has-text("Vào bằng tài khoản thử")');
  await page.waitForLoadState("networkidle");
}
async function reveal(page) {
  const h = await page.evaluate(() => (document.getElementById("app-scroll") ?? document.body).scrollHeight);
  for (let y = 0; y < h; y += 450) {
    await page.evaluate((t) => (document.getElementById("app-scroll") ?? window).scrollTo(0, t), y);
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(800);
  await page.evaluate(() => (document.getElementById("app-scroll") ?? window).scrollTo(0, 0));
  await page.waitForTimeout(250);
}

// 1. Trang đăng nhập
const anon = await mk();
const p0 = await anon.newPage();
await p0.goto(`${base}/login`);
await p0.screenshot({ path: `${out}/01-login.png` });
ok("Trang đăng nhập có nút Google", await p0.locator('a[href^="/api/auth/google"]').count());
await p0.goto(`${base}/ho-so`);
ok("Chưa đăng nhập bị chuyển về /login", p0.url().includes("/login"), p0.url());

// 2. Giảng viên mới: vào dùng ngay, không cần chờ duyệt
const lecturer = await mk();
const lp = await lecturer.newPage();
await login(lp, "gv.test@hcmute.edu.vn", "Nguyễn Văn Thử");
ok("Tài khoản mới vào thẳng dashboard (không cần duyệt)", lp.url() === `${base}/`, lp.url());

// 3. Admin khoá tài khoản (tính năng khoá vẫn giữ)
const admin = await mk();
const ap = await admin.newPage();
await login(ap, "thaitrungnho270306@gmail.com", "Trung Admin");
ok("Email trong ADMIN_EMAILS vào thẳng dashboard", ap.url() === `${base}/`, ap.url());
await ap.goto(`${base}/admin`);
await ap.waitForSelector("table tbody tr");
await ap.fill('input[aria-label="Tìm kiếm"]', "Nguyễn Văn Thử");
await ap.waitForTimeout(700);
await ap.screenshot({ path: `${out}/03-admin-users.png` });
await ap.click('tr:has-text("Nguyễn Văn Thử") button:has-text("Khoá")');
await ap.waitForTimeout(600);
ok("Admin khoá tài khoản thành công", await ap.locator('tr:has-text("Nguyễn Văn Thử") >> text=Đã khoá').count());
await lp.goto(`${base}/ho-so`);
ok("Tài khoản bị khoá không vào được hồ sơ", lp.url().endsWith("/pending"), lp.url());
await lp.screenshot({ path: `${out}/02-pending.png` });
await ap.click('tr:has-text("Nguyễn Văn Thử") button:has-text("Mở khoá")');
await ap.waitForTimeout(600);

// 4. Sau khi mở khoá
await lp.goto(`${base}/`);
ok("Mở khoá xong vào lại được dashboard", lp.url() === `${base}/`, lp.url());
await reveal(lp);
await lp.screenshot({ path: `${out}/04-dashboard.png`, fullPage: true });
const notif = await lp.request.get(`${base}/api/notifications`).then((r) => r.json());
ok("Có thông báo về khoá/mở khoá tài khoản", notif.items?.some((n) => /khoá/.test(n.body)));

// 5. Hồ sơ: chế độ chỉnh sửa
await lp.goto(`${base}/ho-so`);
ok("Mặc định chưa sửa được (input disabled)", await lp.locator('input[disabled]').count() > 3);
await lp.click('button:has-text("Chỉnh sửa")');
// Ô chọn có tìm kiếm (SearchSelect): mở danh sách, gõ để lọc, chọn mục
const pick = async (label, option) => {
  const field = lp.locator(`div:has(> span:text-is("${label}"))`).first();
  await field.locator('button[aria-haspopup="listbox"]').click();
  await lp.locator('input[aria-label="Tìm trong danh sách"]').fill(option.slice(0, 4));
  await lp.locator(`[role="option"]:text-is("${option}")`).click();
};
await pick("Nơi sinh (tỉnh/thành)", "Hà Nội");
await pick("Dân tộc", "Kinh");
await pick("Khoa", "Khoa Công nghệ Thông tin");
ok("Danh sách có ô tìm kiếm lọc nhanh", (await lp.locator('button[aria-haspopup="listbox"]:has-text("Hà Nội")').count()) > 0);
await lp.screenshot({ path: `${out}/05-profile-edit.png`, fullPage: true });

// Đang sửa dở mà chuyển tab: hệ thống nhắc lưu; ở đây chọn "chuyển tab, chưa lưu" để đi tiếp
const gotoTab = async (name) => {
  await lp.click(`aside a:has-text("${name}")`);
  await lp.waitForTimeout(700); // đổi ?tab= cần một nhịp điều hướng
  const warn = lp.locator('[role="dialog"]:has-text("chưa lưu")');
  const asked = (await warn.count()) > 0;
  if (asked) await warn.locator('button:has-text("Chuyển tab, chưa lưu")').click();
  return asked;
};
ok("Chuyển tab khi chưa lưu: có nhắc lưu", await gotoTab("Đào tạo"));
// thêm học vị Thạc sĩ
await lp.click('button:has-text("Thêm")');
await lp.click('button:has-text("Học vị")');
await lp.locator('[role="dialog"] select').nth(0).selectOption("thac-si");
const thesisLabel = await lp.locator('[role="dialog"] >> text=Tên luận văn').count();
ok("Tên đề tài chuẩn hoá: Thạc sĩ → luận văn", thesisLabel > 0);
await lp.locator('[role="dialog"] input:not([type="date"]):not([type="number"]):not([type="file"])').nth(0).fill("Công nghệ thông tin");
await lp.locator('[role="dialog"] input:not([type="date"]):not([type="number"]):not([type="file"])').nth(1).fill("Đại học Bách khoa TP.HCM");
await lp.locator('[role="dialog"] select').nth(2).selectOption("2020"); // Bậc học, Hệ, Năm (nước = ô tìm kiếm)
await lp.click('[role="dialog"] button:has-text("Lưu")');
await lp.waitForTimeout(300);
ok("Học vị đã thêm vào bảng", await lp.locator("td:has-text('Thạc sĩ')").count());

// ràng buộc học hàm
await lp.click('button:has-text("Thêm")');
await lp.click('button:has-text("Học hàm")');
const pgsDisabled = (await lp.locator('[role="dialog"] option[value="Phó giáo sư"]').getAttribute('disabled')) !== null;
ok("Chưa có Tiến sĩ → không chọn được Phó giáo sư", pgsDisabled);
await lp.screenshot({ path: `${out}/06-title-constraint.png` });
await lp.click('[role="dialog"] button:has-text("Huỷ")');

// công bố
await gotoTab("Công bố khoa học");
await lp.click('button:has-text("Thêm")');
await lp.click('[role="dialog"] button[role="tab"]:has-text("Nhập thủ công")'); // mặc định mở tab tìm DOI
await lp.locator('[role="dialog"] input:not([type="date"]):not([type="number"]):not([type="file"])').nth(0).fill("Ứng dụng học máy trong dự báo phụ tải điện");
await lp.locator('[role="dialog"] input:not([type="date"]):not([type="number"]):not([type="file"])').nth(1).fill("Nguyễn Văn Thử");
await lp.click('[role="dialog"] button:has-text("Lưu")');
await lp.waitForTimeout(300);
ok("Công bố đã thêm", await lp.locator("td:has-text('dự báo phụ tải')").count());

// bổ sung: hội đồng bị khoá
await gotoTab("Thông tin bổ sung");
const councilBtn = lp.locator('button[role="switch"][aria-label="Đồng ý tham gia hội đồng"]');
ok("Hội đồng bị khoá khi chưa là Tiến sĩ", await councilBtn.isDisabled());
await lp.locator('button[role="switch"][aria-label="Đồng ý làm người hướng dẫn"]').click();
await lp.screenshot({ path: `${out}/07-extra.png`, fullPage: true });

// lưu
await lp.click('button:has-text("Lưu thay đổi")');
await lp.waitForTimeout(800);
const me = await lp.request.get(`${base}/api/profile`).then((r) => r.json());
ok("Hồ sơ đã lưu vào server", me.profile.degrees.length === 1 && me.profile.publications.length === 1 && me.profile.extra.mentor);
ok("Dữ liệu chuẩn (nơi sinh = Hà Nội)", me.profile.basic.birthPlace === "Hà Nội");

// API từ chối vi phạm ràng buộc
const bad = await lp.request.put(`${base}/api/profile`, { data: { ...me.profile, basic: { ...me.profile.basic, academicTitle: "Giáo sư" } } });
ok("Server từ chối Giáo sư khi chưa là Tiến sĩ (422)", bad.status() === 422, `status ${bad.status()}`);

// 6. Xuất docx
await lp.goto(`${base}/xuat-cv`);
await reveal(lp);
await lp.screenshot({ path: `${out}/08-export.png` });
const docx = await lp.request.get(`${base}/api/export?books=1&awards=1&format=docx`);
const buf = await docx.body();
writeFileSync(`${out}/LLKH-test.docx`, buf);
ok("Xuất .docx hợp lệ (PK zip)", docx.ok() && buf.subarray(0, 2).toString() === "PK" && buf.length > 5000, `${buf.length} bytes`);
const other = await lp.request.get(`${base}/api/export?userId=demo1&format=docx`);
ok("Giảng viên không tải được hồ sơ người khác", other.status() === 401, `status ${other.status()}`);

// 7. Import CV (không có AI): DOCX cơ bản
const imp = await lp.request.post(`${base}/api/ai/parse`, {
  multipart: { file: { name: "cv.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: buf }, mode: "cv" },
});
const impJson = await imp.json();
ok("Parse CV trả kết quả (cơ bản hoặc AI)", imp.ok() && impJson.data, `mode=${impJson.mode}`);
await lp.goto(`${base}/nhap-cv`);
await reveal(lp);
await lp.screenshot({ path: `${out}/09-import.png` });

// 8. Chatbot
const chat = await lp.request.post(`${base}/api/chat`, { data: { messages: [{ role: "user", content: "Làm sao xuất file word?" }] } });
ok("Chatbot trả lời", (await chat.json()).reply?.length > 10);

// 9. Admin: tra cứu, lọc nhu cầu, báo cáo, ghép cặp
await ap.goto(`${base}/admin`);
await ap.waitForSelector("table tbody tr");
await reveal(ap);
const users = await ap.request.get(`${base}/api/admin/users`).then((r) => r.json());
ok("Admin thấy danh sách người dùng", users.rows.length >= 2, `${users.rows.length} hồ sơ`);
const byPaper = await ap.request.get(`${base}/api/admin/users?q=${encodeURIComponent("phu tai dien")}`).then((r) => r.json());
ok("Tìm theo tên bài báo (không dấu) ra đúng GV", byPaper.rows.some((r) => r.name.includes("Thử")));
const needRes = await ap.request.get(`${base}/api/admin/users?need=research`).then((r) => r.json());
ok("Lọc nhu cầu nghiên cứu", Array.isArray(needRes.rows));
const csv = await ap.request.get(`${base}/api/admin/users?format=csv`);
const csvText = await csv.text();
ok("CSV danh sách không chứa email/điện thoại", !/@/.test(csvText) && !/Điện thoại|Email/i.test(csvText));
const rep = await ap.request.get(`${base}/api/admin/report?group=faculty&period=quarter&year=2025&min=1`).then((r) => r.json());
ok("Báo cáo theo khoa", Array.isArray(rep.rows));
const forbidden = await lp.request.get(`${base}/api/admin/users`);
ok("Giảng viên không gọi được API admin (401)", forbidden.status() === 401);
await ap.screenshot({ path: `${out}/10-admin.png`, fullPage: true });
const match = await ap.request.post(`${base}/api/admin/match`).then((r) => r.json());
ok("Ghép cặp chạy được", typeof match.candidates === "number", `${match.candidates} ứng viên, ${match.pairs?.length} cặp, engine=${match.engine}`);

// 10. Đăng xuất
await lp.goto(`${base}/`);
await lp.click('button:has-text("Đăng xuất")');
await lp.waitForLoadState("networkidle");
ok("Đăng xuất về /login", lp.url().includes("/login"));

await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} đạt`);
process.exit(failed.length ? 1 : 0);
