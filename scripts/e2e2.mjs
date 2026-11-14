// Kiểm thử các tính năng đợt chỉnh sửa 1: ràng buộc dữ liệu, file PDF, tìm bài báo, thống kê admin, bảo mật.
// Cần: app đang chạy (production) với Supabase giả lập (scripts/mock-supabase.mjs) và ALLOW_DEMO_ADMIN=1.
import { chromium } from "playwright";
import { SignJWT } from "jose";
import { readFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(!!cond);
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
};
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);

const browser = await chromium.launch();
async function session(email, name) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${base}/login`);
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="email"]', email);
  await page.click('button:has-text("Vào bằng tài khoản thử")');
  await page.waitForLoadState("networkidle");
  return { ctx, page };
}

const admin = await session("thaitrungnho270306@gmail.com", "Trung Admin");
const gv = await session("gv.moi@hcmute.edu.vn", "Lê Văn Mới");
const gv2 = await session("gv.khac@hcmute.edu.vn", "Phạm Khác");

// Duyệt 2 giảng viên
const users = await admin.page.request.get(`${base}/api/admin/users`).then((r) => r.json());
for (const email of ["gv.moi@hcmute.edu.vn", "gv.khac@hcmute.edu.vn"]) {
  const u = users.rows.find((r) => r.email === email);
  const r = await admin.page.request.patch(`${base}/api/admin/users`, { data: { id: u.id, status: "approved" } });
  ok(`Admin duyệt ${email}`, r.ok());
}

const prof = (await gv.page.request.get(`${base}/api/profile`).then((r) => r.json())).profile;
const put = (patch) => gv.page.request.put(`${base}/api/profile`, { data: { ...prof, ...patch } });
const basic = (b) => ({ basic: { ...prof.basic, ...b } });

// ---- Ràng buộc dữ liệu (server) ----
ok("SĐT 9 số bị từ chối", (await put(basic({ phoneMobile: "090312345" }))).status() === 422);
ok("SĐT 10 số được chấp nhận", (await put(basic({ phoneMobile: "0903123456" }))).ok());
ok("CCCD 11 số bị từ chối", (await put(basic({ citizenId: "07912345678" }))).status() === 422);
ok("CCCD 12 số được chấp nhận", (await put(basic({ citizenId: "079123456789" }))).ok());
ok("Ngày sinh ở tương lai bị từ chối", (await put(basic({ birthDate: "2999-01-01" }))).status() === 422);
const proj = (o) => ({ id: "p1", name: "Đề tài thử", startYear: "2022", endYear: "", level: "Cấp Trường", role: "Thành viên", rank: "Tốt", budget: "", budgetUnit: "triệu VND", ...o });
ok("Đề tài đạt mà thiếu năm nghiệm thu bị từ chối", (await put({ projects: [proj({})] })).status() === 422);
ok("Đề tài 'Không đạt' không cần năm nghiệm thu", (await put({ projects: [proj({ rank: "Không đạt" })] })).ok());
ok("Đề tài nghiệm thu trước năm bắt đầu bị từ chối", (await put({ projects: [proj({ endYear: "2020" })] })).status() === 422);

// ---- Giao diện: báo đỏ ngay ----
await gv.page.goto(`${base}/ho-so`);
await gv.page.click('button:has-text("Chỉnh sửa")');
const phone = gv.page.locator('input[placeholder="10 chữ số"]').nth(2);
await phone.fill("12345");
ok("SĐT thiếu số: báo đỏ ngay", await gv.page.locator("text=Phải đủ 10 số").count());
const dob = gv.page.locator('input[placeholder="dd/mm/yyyy"]').first();
await dob.fill("01012999");
ok("Ngày tương lai: báo đỏ ngay", await gv.page.locator("text=Không được chọn ngày trong tương lai").count());
await dob.fill("05111988");
ok("Ngày nhập theo thứ tự dd/mm/yyyy", (await dob.inputValue()) === "05/11/1988", await dob.inputValue());
await gv.page.locator('[aria-haspopup="listbox"]:has-text("— Chọn —")').first().click();
ok("Danh sách tỉnh/dân tộc có kính lúp tìm kiếm", await gv.page.locator('input[aria-label="Tìm trong danh sách"]').count());
await gv.page.keyboard.press("Escape");
await gv.page.screenshot({ path: "docs/screenshots/11-validation.png", fullPage: true });

// Chức vụ có mục Khác
const pos = gv.page.locator('div:has(> span:text-is("Chức vụ (hiện tại hoặc trước khi nghỉ hưu)")) button[aria-haspopup="listbox"]').first();
await pos.click();
await gv.page.locator("text=Khác (tự nhập)").click();
ok("Chức vụ có mục Khác để tự nhập", await gv.page.locator('input[placeholder="Nhập chức vụ của bạn"]').count());

// ---- File PDF đính kèm ----
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const sign = await gv.page.request.post(`${base}/api/files`, { data: { name: "bai-bao.pdf", size: pdf.length, type: "application/pdf" } }).then((r) => r.json());
ok("Xin quyền tải lên (kho Supabase)", sign.mode === "remote" && sign.path?.startsWith("") && sign.uploadUrl, sign.mode);
const upRes = await gv.page.request.put(sign.uploadUrl, {
  multipart: { cacheControl: "3600", "": { name: "bai-bao.pdf", mimeType: "application/pdf", buffer: pdf } },
});
ok("Tải file lên bằng signed URL", upRes.ok(), `HTTP ${upRes.status()}`);
const got = await gv.page.request.get(`${base}/api/files?path=${encodeURIComponent(sign.path)}`);
const gotBuf = await got.body();
ok("Chủ sở hữu xem lại được file PDF", got.ok() && gotBuf.subarray(0, 4).toString() === "%PDF", `HTTP ${got.status()}`);
const other = await gv2.page.request.get(`${base}/api/files?path=${encodeURIComponent(sign.path)}`, { maxRedirects: 0 });
ok("Giảng viên khác KHÔNG xem được file", other.status() === 403, `HTTP ${other.status()}`);
const adm = await admin.page.request.get(`${base}/api/files?path=${encodeURIComponent(sign.path)}`);
ok("Admin xem được file", adm.ok());
const bad = await gv.page.request.post(`${base}/api/files`, { data: { name: "virus.exe", size: 100, type: "application/x-msdownload" } });
ok("Từ chối file không phải PDF", bad.status() === 400);

// ---- Công bố có DOI + file; thống kê admin ----
const pub = { id: "pub1", kind: "journal", form: "Tạp chí quốc tế (ISI/Scopus)", title: "Deep learning", authors: "Y. LeCun", venue: "Nature", issn: "0028-0836", doi: "10.1038/nature14539", url: "", year: String(new Date().getFullYear()), month: "2", note: "", verify: "verified", verifyUrl: "https://doi.org/10.1038/nature14539", fileId: sign.path, fileName: "bai-bao.pdf" };
const saved = await put({ publications: [pub], basic: { ...prof.basic, faculty: "Khoa Công nghệ Thông tin", phoneMobile: "0903123456" } });
ok("Lưu công bố có DOI + file đính kèm", saved.ok());
const list = await admin.page.request.get(`${base}/api/admin/publications`).then((r) => r.json());
const mine = list.items.find((i) => i.id === "pub1");
ok("Admin thấy công bố kèm DOI và file", mine && mine.doi && mine.fileId);
const ov = await admin.page.request.get(`${base}/api/admin/overview`).then((r) => r.json());
ok("Tổng quan admin có số liệu + biểu đồ", ov.totals.publications >= 1 && ov.byYear.length === 6 && ov.byQuarter.length === 4, JSON.stringify(ov.totals));
ok("Biểu đồ theo khoa có dữ liệu", ov.byGroup.some((g) => g.label === "Khoa Công nghệ Thông tin" && g.value >= 1));
await admin.page.goto(`${base}/`);
await admin.page.waitForSelector("text=Công bố theo năm");
await admin.page.waitForTimeout(1200);
await admin.page.screenshot({ path: "docs/screenshots/12-admin-overview.png", fullPage: true });
await admin.page.click('aside a:has-text("Công bố khoa học")');
await admin.page.waitForSelector("text=Deep learning");
await admin.page.screenshot({ path: "docs/screenshots/13-admin-publications.png", fullPage: true });
ok("Tab Công bố khoa học hiện danh sách chi tiết", true);

// ---- Tìm bài báo (Crossref): danh sách để chọn ----
const sr = await gv.page.request.get(`${base}/api/papers/search?q=${encodeURIComponent("Deep learning LeCun Bengio Hinton")}`);
const srj = await sr.json();
ok("Tìm bài báo trả về danh sách để chọn", sr.ok() && Array.isArray(srj.results) && srj.results.length > 1, `${srj.results?.length ?? 0} kết quả`);

// ---- Xuất CV: xem trước + Word/PDF ----
await gv.page.goto(`${base}/xuat-cv`);
await gv.page.waitForSelector('iframe[title="Xem trước Lý lịch khoa học"]');
const src = await gv.page.locator('iframe[title="Xem trước Lý lịch khoa học"]').getAttribute("src");
ok("Có bản xem trước CV (nhúng đúng file PDF sẽ tải)", src?.includes("format=pdf") && src.includes("inline=1"), src ?? "");
ok("Có nút xuất Word và PDF", (await gv.page.locator("text=Tải file Word").count()) && (await gv.page.locator("text=Tải file PDF").count()));
await gv.page.waitForTimeout(900);
await gv.page.screenshot({ path: "docs/screenshots/14-export-preview.png", fullPage: true });
const pdfOut = await (await gv.page.request.get(`${base}${src.split("#")[0]}`)).body();
ok("File PDF xem trước hợp lệ", pdfOut.subarray(0, 4).toString() === "%PDF" && pdfOut.length > 20000, `${pdfOut.length} bytes`);

// ---- Bảo mật admin ----
const stale = await new SignJWT({ uid: users.rows.find((r) => r.email === "thaitrungnho270306@gmail.com").id })
  .setProtectedHeader({ alg: "HS256" })
  .setIssuedAt(Math.floor(Date.now() / 1000) - 2 * 3600)
  .setExpirationTime("8h")
  .sign(new TextEncoder().encode(env.AUTH_SECRET));
const staleCtx = await browser.newContext();
await staleCtx.addCookies([{ name: "hs_session", value: stale, url: base }]);
const target = users.rows.find((r) => r.email === "gv.khac@hcmute.edu.vn");
const re = await staleCtx.request.patch(`${base}/api/admin/users`, { data: { id: target.id, status: "locked" } });
const rej = await re.json();
ok("Phiên admin cũ (>1 giờ) phải đăng nhập lại để duyệt/khoá", re.status() === 401 && rej.reauth === true);
const readOnly = await staleCtx.request.get(`${base}/api/admin/overview`);
ok("Phiên cũ vẫn xem được số liệu (chỉ chặn thao tác nhạy cảm)", readOnly.ok());
const lock = await admin.page.request.patch(`${base}/api/admin/users`, { data: { id: target.id, status: "locked" } });
ok("Phiên mới khoá được tài khoản", lock.ok());
const audit = await admin.page.request.get(`${base}/api/admin/audit`).then((r) => r.json());
ok("Nhật ký ghi lại thao tác admin", audit.items.some((a) => a.action.startsWith("status:") && a.target === "gv.khac@hcmute.edu.vn"), `${audit.items.length} dòng`);
const lecturerAudit = await gv.page.request.get(`${base}/api/admin/audit`);
ok("Giảng viên không đọc được nhật ký", lecturerAudit.status() === 401);
const hdr = (await gv.page.request.get(`${base}/login`)).headers();
ok("Có header bảo mật (X-Frame-Options, nosniff)", hdr["x-frame-options"] === "SAMEORIGIN" && hdr["x-content-type-options"] === "nosniff");

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} đạt`);
process.exit(failed ? 1 : 0);
