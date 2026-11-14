// Kiểm thử "Hồ sơ trực tuyến" (ORCID, Scholar, LinkedIn…). Cần app chạy + mock Supabase + ALLOW_DEMO_ADMIN=1.
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3000";
const results = [];
const ok = (n, c, x = "") => {
  results.push(!!c);
  console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? " — " + x : ""}`);
};
const browser = await chromium.launch();
async function login(email, name) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${base}/login`);
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="email"]', email);
  await page.click('button:has-text("Vào bằng tài khoản thử")');
  await page.waitForLoadState("networkidle");
  return page;
}
const admin = await login("thaitrungnho270306@gmail.com", "Trung Admin");
const gv = await login("gv.online@hcmute.edu.vn", "Võ Trực Tuyến");
const me = (await (await admin.request.get(`${base}/api/admin/users`)).json()).rows.find((r) => r.email === "gv.online@hcmute.edu.vn");
await admin.request.patch(`${base}/api/admin/users`, { data: { id: me.id, status: "approved" } });

const prof = (await (await gv.request.get(`${base}/api/profile`)).json()).profile;
ok("Hồ sơ cũ/mới luôn có trường online", prof.online && Array.isArray(prof.online.others));
const put = (online) => gv.request.put(`${base}/api/profile`, { data: { ...prof, online: { ...prof.online, ...online } } });

ok("ORCID sai định dạng bị từ chối", (await put({ orcid: "123" })).status() === 422);
ok("ORCID đúng định dạng được chấp nhận", (await put({ orcid: "0000-0002-1825-0097" })).ok());
ok("Liên kết javascript: bị từ chối", (await put({ website: "javascript:alert(1)" })).status() === 422);
ok("Liên kết không phải https/http bị từ chối", (await put({ website: "ftp://abc.com" })).status() === 422);
ok("LinkedIn trỏ sai miền bị từ chối", (await put({ linkedin: "https://evil.com/in/abc" })).status() === 422);
ok("Google Scholar đúng miền được chấp nhận", (await put({ scholar: "https://scholar.google.com/citations?user=abc" })).ok());
ok("Liên kết khác thiếu tên bị từ chối", (await put({ others: [{ id: "1", label: "", url: "https://scopus.com/x" }] })).status() === 422);
ok("Giới thiệu quá 500 ký tự bị từ chối", (await put({ bio: "a".repeat(501) })).status() === 422);

// Giao diện: nhập & lưu qua tab Hồ sơ trực tuyến
await gv.goto(`${base}/ho-so?tab=online`);
await gv.waitForSelector("text=Chỉ hiện trên web và trang admin");
await gv.click('button:has-text("Chỉnh sửa")');
await gv.fill('input[placeholder="0000-0000-0000-0000"]', "0000-0002-1825-0097");
await gv.fill('input[placeholder="https://www.linkedin.com/in/…"]', "https://www.linkedin.com/in/vo-truc-tuyen");
await gv.fill('input[placeholder="https://github.com/…"]', "https://github.com/votructuyen");
await gv.click('button:has-text("Thêm liên kết")');
await gv.fill('input[placeholder="Tên (VD: Scopus)"]', "Scopus");
await gv.locator('input[placeholder="https://"]').last().fill("https://www.scopus.com/authid/detail.uri?authorId=123");
await gv.fill("textarea", "Nghiên cứu học máy ứng dụng trong giáo dục kỹ thuật.");
await gv.fill('input[placeholder="https://www.linkedin.com/in/…"]', "linkedin.com/in/sai");
ok("Nhập sai LinkedIn: báo đỏ ngay", await gv.locator("text=phải là địa chỉ bắt đầu bằng https").count());
await gv.fill('input[placeholder="https://www.linkedin.com/in/…"]', "https://www.linkedin.com/in/vo-truc-tuyen");
await gv.screenshot({ path: "docs/screenshots/16-online-profile.png", fullPage: true });
await gv.click('button:has-text("Lưu thông tin web")');
await gv.waitForTimeout(1000);
const saved = (await (await gv.request.get(`${base}/api/profile`)).json()).profile.online;
ok("Lưu thông tin web thành công", saved.linkedin.includes("linkedin.com") && saved.github.includes("github.com") && saved.others.length === 1);

await gv.goto(`${base}/`);
await gv.waitForSelector("text=Liên kết của bạn");
const href = await gv.locator('a:has-text("LinkedIn")').first().getAttribute("href");
const rel = await gv.locator('a:has-text("LinkedIn")').first().getAttribute("rel");
ok("Tổng quan hiện liên kết LinkedIn (mở tab mới, noopener)", href?.startsWith("https://www.linkedin.com/") && /noopener/.test(rel ?? ""));
ok("Tổng quan hiện liên kết ORCID", await gv.locator('a[href="https://orcid.org/0000-0002-1825-0097"]').count());
await gv.screenshot({ path: "docs/screenshots/17-online-dashboard.png", fullPage: true });

// Không xuất ra lý lịch
await gv.goto(`${base}/xuat-cv`);
await gv.waitForSelector('iframe[title="Xem trước Lý lịch khoa học"]');
const { extractText, getDocumentProxy } = await import("unpdf");
const pdfBuf = await (await gv.request.get(`${base}/api/export?format=pdf&books=1&awards=1`)).body();
const cvText = (await extractText(await getDocumentProxy(new Uint8Array(pdfBuf)), { mergePages: true })).text;
ok("File PDF xuất ra KHÔNG chứa ORCID/LinkedIn/giới thiệu", !/0000-0002|linkedin|github|học máy ứng dụng/i.test(cvText));

// Admin thấy
const ap = (await (await admin.request.get(`${base}/api/admin/profile?id=${me.id}`)).json()).profile;
ok("Admin xem được hồ sơ trực tuyến của giảng viên", ap.online.orcid === "0000-0002-1825-0097" && ap.online.bio.includes("học máy"));

await browser.close();
const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad}/${results.length} đạt`);
process.exit(bad ? 1 : 0);
