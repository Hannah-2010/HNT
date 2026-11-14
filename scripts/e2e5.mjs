// Kiểm thử nhiều trường: nhận diện theo email, chọn trường, logo/khoa riêng, cách ly dữ liệu admin.
// Cần app chạy + mock Supabase (dữ liệu sạch) + ALLOW_DEMO_ADMIN=1 + ADMIN_EMAILS có thaitrungnho270306@gmail.com.
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3000";
const results = [];
const ok = (n, c, x = "") => {
  results.push(!!c);
  console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? " — " + x : ""}`);
};
const browser = await chromium.launch();

async function login(email, name, school) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${base}/login${school ? `?school=${school}` : ""}`);
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="email"]', email);
  await page.click('button:has-text("Vào bằng tài khoản thử")');
  await page.waitForLoadState("networkidle");
  return page;
}
const sidebarLogo = (p) => p.locator("aside img").first().getAttribute("src");

// Trang đăng nhập đổi theo trường được chọn
const anon = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await anon.goto(`${base}/login`);
ok("Đăng nhập mặc định: logo HCMUTE", (await anon.locator('img[alt^="Logo"]').first().getAttribute("src"))?.includes("hcmute-logo"));
ok("Có ô chọn trường", (await anon.locator("select#school option").count()) >= 2);
await anon.selectOption("select#school", "demo");
await anon.waitForURL(/school=demo/);
await anon.waitForSelector("text=Trường Đại học Mẫu");
ok("Chọn trường Mẫu: logo + tên + tên miền email đổi theo", (await anon.locator('img[alt^="Logo"]').first().getAttribute("src"))?.includes("demo-logo") && ((await anon.locator('input[name="email"]').getAttribute("placeholder")) ?? "").includes("@demo-university.edu.vn"));
await anon.screenshot({ path: "docs/screenshots/18-login-demo-school.png" });

// Nhận diện theo tên miền email (kể cả khi đang chọn trường khác)
const gvA = await login("gv.a@hcmute.edu.vn", "Giảng Viên A", "demo");
ok("Email @hcmute.edu.vn → trường HCMUTE (tự nhận diện, bỏ qua lựa chọn)", (await sidebarLogo(gvA))?.includes("hcmute-logo"));
const gvB = await login("gv.b@demo-university.edu.vn", "Giảng Viên B");
ok("Email @demo-university.edu.vn → trường Mẫu, sidebar đổi logo", (await sidebarLogo(gvB))?.includes("demo-logo"));
ok("Sidebar hiện tên trường Mẫu", (await gvB.locator("aside").innerText()).includes("Trường Đại học Mẫu"));
const gvC = await login("gmail.ca.nhan.c@gmail.com", "Gmail C", "demo");
ok("Gmail cá nhân + chọn trường Mẫu → trường Mẫu", (await sidebarLogo(gvC))?.includes("demo-logo"));

// Khoa theo trường
await gvB.goto(`${base}/ho-so`);
await gvB.click('button:has-text("Chỉnh sửa")');
ok("Hồ sơ trường Mẫu: đơn vị công tác mặc định là tên trường Mẫu", (await (await gvB.request.get(`${base}/api/profile`)).json()).profile.basic.workUnit === "Trường Đại học Mẫu");
const profB = (await (await gvB.request.get(`${base}/api/profile`)).json()).profile;
const put = (page, prof, faculty) => page.request.put(`${base}/api/profile`, { data: { ...prof, basic: { ...prof.basic, faculty } } });
ok("Khoa của trường khác bị từ chối (422)", (await put(gvB, profB, "Khoa Công nghệ Thông tin")).status() === 422);
ok("Khoa đúng trường được chấp nhận", (await put(gvB, profB, "Khoa Luật")).ok());
const profA = (await (await gvA.request.get(`${base}/api/profile`)).json()).profile;
ok("Trường HCMUTE: đơn vị công tác mặc định đúng", profA.basic.workUnit.includes("Công nghệ Kỹ thuật"));
ok("Trường HCMUTE nhận khoa HCMUTE", (await put(gvA, profA, "Khoa Công nghệ Thông tin")).ok());
ok("Trường HCMUTE từ chối khoa của trường Mẫu", (await put(gvA, profA, "Khoa Luật")).status() === 422);

// Danh sách khoa trong giao diện (ô chọn Khoa)
await gvB.goto(`${base}/ho-so`);
await gvB.click('button:has-text("Chỉnh sửa")');
await gvB.locator('button[aria-haspopup="listbox"]:has-text("Khoa Luật")').click();
const optsText = await gvB.locator("body").innerText();
ok("Danh sách khoa trên giao diện là của trường Mẫu", optsText.includes("Khoa Y Dược") && !optsText.includes("Khoa Cơ khí Chế tạo máy"));
await gvB.screenshot({ path: "docs/screenshots/19-demo-school-profile.png" });

// Admin trường Mẫu (ADMIN_EMAILS): chỉ thấy người của trường mình
const adminDemo = await login("thaitrungnho270306@gmail.com", "Trung Admin", "demo");
const rows = (await (await adminDemo.request.get(`${base}/api/admin/users`)).json()).rows;
const emails = rows.map((r) => r.email);
ok("Admin trường Mẫu thấy giảng viên trường Mẫu", emails.includes("gv.b@demo-university.edu.vn") && emails.includes("gmail.ca.nhan.c@gmail.com"));
ok("Admin trường Mẫu KHÔNG thấy người của trường HCMUTE", !emails.some((e) => e.endsWith("hcmute.edu.vn")), emails.join(", "));
const idA = (await (await adminDemo.request.get(`${base}/api/admin/users?q=gv.a`)).json()).rows;
ok("Tìm kiếm cũng không lộ người trường khác", idA.length === 0);
const userA = (await (await gvA.request.get(`${base}/api/profile`)).json()).user;
ok("Admin trường Mẫu xem hồ sơ người trường khác → 404", (await adminDemo.request.get(`${base}/api/admin/profile?id=${userA.id}`)).status() === 404);
ok("Admin trường Mẫu tải CV người trường khác → 404", (await adminDemo.request.get(`${base}/api/export?userId=${userA.id}&format=pdf`)).status() === 404);
ok("Admin trường Mẫu khoá người trường khác → 404", (await adminDemo.request.patch(`${base}/api/admin/users`, { data: { id: userA.id, status: "locked" } })).status() === 404);
const ov = await (await adminDemo.request.get(`${base}/api/admin/overview`)).json();
ok("Thống kê của admin chỉ tính trường mình (2 giảng viên)", ov.totals.lecturers === 2, `lecturers=${ov.totals.lecturers}`);
await adminDemo.goto(`${base}/admin`);
await adminDemo.waitForSelector("text=Admin Dashboard");
ok("Giao diện admin dùng logo trường Mẫu", (await sidebarLogo(adminDemo))?.includes("demo-logo"));
await adminDemo.screenshot({ path: "docs/screenshots/20-admin-demo-school.png" });

await browser.close();
const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad}/${results.length} đạt`);
process.exit(bad ? 1 : 0);
