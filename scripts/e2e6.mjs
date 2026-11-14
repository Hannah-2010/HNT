// Kiểm thử phân quyền 4 vai trò: giảng viên · quản lý đơn vị (khoa/bộ môn) · admin trường · nhà phát triển.
// Cần: app đang chạy với mock Supabase sạch, ALLOW_DEMO_LOGIN=1 ALLOW_DEMO_ADMIN=1 DEVELOPER_EMAILS=dev.test@hcmute.edu.vn
// và ADMIN_EMAILS chứa thaitrungnho270306@gmail.com (xem .env.local). Dùng: node scripts/e2e6.mjs [url]
import { chromium } from "playwright";
import * as mupdf from "mupdf";

const base = process.argv[2] ?? "http://localhost:3000";
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(!!cond);
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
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
const get = async (p, path) => {
  const r = await p.request.get(`${base}${path}`);
  return { status: r.status(), json: await r.json().catch(() => ({})), res: r };
};
const patch = (p, data) => p.request.patch(`${base}/api/admin/users`, { data });

const FAC_IT = "Khoa Công nghệ Thông tin";
const FAC_ME = "Khoa Cơ khí Chế tạo máy";
const year = String(new Date().getFullYear());
const pub = (id) => ({ id, kind: "journal", form: "Tạp chí trong nước", title: `Bài ${id}`, authors: "A", venue: "", issn: "", doi: "", year, month: "2", note: "", verify: "", verifyUrl: "" });

const admin = await login("thaitrungnho270306@gmail.com", "Trung Admin");
const dev = await login("dev.test@hcmute.edu.vn", "Dev Vận Hành");
const a = await login("gv.a@hcmute.edu.vn", "Giảng Viên A");
const b = await login("gv.b@hcmute.edu.vn", "Giảng Viên B");
const c = await login("gv.c@hcmute.edu.vn", "Giảng Viên C");
const m = await login("gv.m@hcmute.edu.vn", "Trưởng Khoa M");

// Hồ sơ mẫu có đủ thông tin cá nhân nhạy cảm
async function fill(page, faculty, department, extra = {}) {
  const cur = (await (await page.request.get(`${base}/api/profile`)).json()).profile;
  const r = await page.request.put(`${base}/api/profile`, {
    data: {
      ...cur,
      basic: { ...cur.basic, faculty, department, birthDate: "1985-05-05", citizenId: "012345678901", phoneMobile: "0912345678", address: "12 Đường Bí Mật, Thủ Đức", ...extra },
      publications: [pub(`p-${cur.basic.email}`)],
    },
  });
  return r.status();
}
const sa = await fill(a, FAC_IT, "Bộ môn Mạng");
const sb = await fill(b, FAC_ME, "Bộ môn Chế tạo");
const sc = await fill(c, FAC_IT, "Bộ môn Phần mềm");
ok("Tạo 3 hồ sơ mẫu (CNTT/Mạng, Cơ khí, CNTT/Phần mềm) có CCCD, điện thoại, địa chỉ", sa === 200 && sb === 200 && sc === 200, `${sa}/${sb}/${sc}`);

// ---------- 1. Admin trường ----------
const rowsAdmin = (await get(admin, "/api/admin/users")).json.rows;
const find = (rows, email) => rows.find((r) => r.email === email);
const uA = find(rowsAdmin, "gv.a@hcmute.edu.vn");
const uB = find(rowsAdmin, "gv.b@hcmute.edu.vn");
const uC = find(rowsAdmin, "gv.c@hcmute.edu.vn");
const uM = find(rowsAdmin, "gv.m@hcmute.edu.vn");
ok("Admin thấy giảng viên toàn trường", uA && uB && uC && uM);
ok("Danh sách của admin không có tài khoản nhà phát triển", !find(rowsAdmin, "dev.test@hcmute.edu.vn"));
const pA = (await get(admin, `/api/admin/profile?id=${uA.id}`)).json;
ok("Admin xem hồ sơ đầy đủ (có CCCD, điện thoại, địa chỉ)", pA.masked === false && pA.profile.basic.citizenId === "012345678901" && pA.profile.basic.phoneMobile === "0912345678");
const aud1 = (await get(admin, "/api/admin/audit")).json.items ?? [];
ok("Mỗi lần admin xem hồ sơ được ghi nhật ký", aud1.some((x) => x.action === "view:profile" && x.target === "gv.a@hcmute.edu.vn"));

// ---------- 2. Cấp quyền quản lý đơn vị ----------
let r = await patch(admin, { id: uM.id, role: "manager", scope: { faculty: FAC_IT }, confirmEmail: "sai@x.vn" });
ok("Cấp quản lý đơn vị sai email xác nhận bị từ chối", r.status() === 400);
r = await patch(admin, { id: uM.id, role: "manager", scope: { faculty: "Khoa không có thật" }, confirmEmail: uM.email });
ok("Khoa không thuộc trường bị từ chối (422)", r.status() === 422);
r = await patch(admin, { id: uM.id, role: "manager", scope: { faculty: FAC_IT }, confirmEmail: uM.email });
ok("Cấp quản lý khoa CNTT thành công", r.ok());
const uAdm = find(rowsAdmin, "thaitrungnho270306@gmail.com");
r = await patch(admin, { id: uAdm.id, role: "manager", scope: { faculty: FAC_IT }, confirmEmail: "thaitrungnho270306@gmail.com" });
ok("Không đặt admin thành quản lý đơn vị bằng cách này", r.status() === 400);

// ---------- 3. Quản lý đơn vị (khoa CNTT) ----------
const rowsM = (await get(m, "/api/admin/users")).json.rows ?? [];
ok("Quản lý khoa CNTT thấy giảng viên CNTT (A, C)", find(rowsM, "gv.a@hcmute.edu.vn") && find(rowsM, "gv.c@hcmute.edu.vn"));
ok("Quản lý khoa CNTT KHÔNG thấy giảng viên khoa Cơ khí", !find(rowsM, "gv.b@hcmute.edu.vn"));
const pAm = (await get(m, `/api/admin/profile?id=${uA.id}`)).json;
const bs = pAm.profile?.basic ?? {};
ok("Quản lý xem hồ sơ trong khoa: thông tin cá nhân bị ẩn", pAm.masked === true && !bs.citizenId && !bs.phoneMobile && !bs.birthDate && !bs.address, JSON.stringify({ c: bs.citizenId, p: bs.phoneMobile }));
ok("Quản lý vẫn thấy thành tích khoa học (công bố, khoa)", pAm.profile.publications.length === 1 && bs.faculty === FAC_IT);
const pBm = await get(m, `/api/admin/profile?id=${uB.id}`);
ok("Quản lý không mở được hồ sơ khoa khác (404)", pBm.status === 404);
const exA = await m.request.get(`${base}/api/export?userId=${uA.id}&format=pdf`);
const doc = mupdf.Document.openDocument(await exA.body(), "application/pdf");
let txt = "";
for (let i = 0; i < doc.countPages(); i++) txt += doc.loadPage(i).toStructuredText().asText();
ok("Quản lý xuất PDF giảng viên trong khoa: có tên, KHÔNG có CCCD/điện thoại/địa chỉ", exA.status() === 200 && txt.includes("Giảng Viên A") && !txt.includes("012345678901") && !txt.includes("0912345678") && !txt.includes("Bí Mật"));
const exB = await m.request.get(`${base}/api/export?userId=${uB.id}&format=pdf`);
ok("Quản lý không xuất được hồ sơ khoa khác", exB.status() === 404);
const exAadm = await admin.request.get(`${base}/api/export?userId=${uA.id}&format=pdf`);
const docAd = mupdf.Document.openDocument(await exAadm.body(), "application/pdf");
let txtAd = "";
for (let i = 0; i < docAd.countPages(); i++) txtAd += docAd.loadPage(i).toStructuredText().asText();
ok("Admin xuất PDF cùng người đó vẫn có đủ thông tin (điện thoại, địa chỉ)", txtAd.includes("0912345678") && txtAd.includes("Bí Mật"));
ok("Chính chủ xuất PDF vẫn đủ thông tin", (await (async () => {
  const x = await a.request.get(`${base}/api/export?format=pdf`);
  const d = mupdf.Document.openDocument(await x.body(), "application/pdf");
  let t = "";
  for (let i = 0; i < d.countPages(); i++) t += d.loadPage(i).toStructuredText().asText();
  return t.includes("0912345678") && t.includes("Bí Mật");
})()));

const ovM = (await get(m, "/api/admin/overview")).json;
ok("Thống kê của quản lý chỉ tính đơn vị mình (2 giảng viên CNTT: A, C)", ovM.totals.lecturers === 2 && ovM.totals.publications === 2, JSON.stringify(ovM.totals));
const pubM = (await get(m, "/api/admin/publications")).json;
ok("Danh sách công bố của quản lý không có người khoa khác", pubM.items.every((x) => x.faculty === FAC_IT) && pubM.total === 2);
const repM = (await get(m, `/api/admin/report?group=faculty&year=${year}`)).json;
ok("Báo cáo của quản lý chỉ có khoa mình", repM.rows.length === 1 && repM.rows[0].name === FAC_IT, JSON.stringify(repM.rows.map((x) => x.name)));
ok("Quản lý không khoá được tài khoản (admin mới được)", (await patch(m, { id: uA.id, status: "locked" })).status() === 401);
ok("Quản lý không cấp quyền được", (await patch(m, { id: uA.id, role: "admin", confirmEmail: uA.email })).status() === 401);
ok("Quản lý không xem được nhật ký bảo mật", (await get(m, "/api/admin/audit")).status === 401);
ok("Quản lý không chạy được ghép cặp", (await m.request.post(`${base}/api/admin/match`)).status() === 401);
ok("Quản lý không nạp được SJR", (await get(m, "/api/admin/sjr")).status === 401);
ok("Quản lý không vào được số liệu hệ thống", (await get(m, "/api/admin/system")).status === 401);

// Giao diện của quản lý
await m.goto(`${base}/admin`, { waitUntil: "networkidle" });
const navTextM = await m.locator("aside").innerText();
ok("Sidebar quản lý: có mục “Quản lý đơn vị”, không có “Nhật ký bảo mật”/“Ghép hướng nghiên cứu”", navTextM.includes("Quản lý đơn vị") && !navTextM.includes("Nhật ký bảo mật") && !navTextM.includes("Ghép hướng nghiên cứu"), navTextM.replace(/\n/g, " | ").slice(0, 160));
const rowBtns = await m.locator('button:has-text("Khoá")').count();
ok("Bảng của quản lý không có nút Khoá/Phân quyền", rowBtns === 0 && (await m.locator('[title="Phân quyền"]').count()) === 0);
await m.click('button:has-text("Giảng Viên A")'); await m.waitForTimeout(500);
ok("Hộp thoại hồ sơ của quản lý ghi chú thông tin cá nhân được ẩn", (await m.locator("text=thông tin cá nhân (ngày sinh, CCCD, điện thoại, địa chỉ) được ẩn").count()) > 0);
await m.screenshot({ path: "docs/screenshots/rbac-manager.png" });

// ---------- 4. Phạm vi bộ môn ----------
r = await patch(admin, { id: uM.id, role: "manager", scope: { faculty: FAC_IT, department: "Bộ môn Mạng" }, confirmEmail: uM.email });
const rowsM2 = (await get(m, "/api/admin/users")).json.rows ?? [];
ok("Thu hẹp phạm vi xuống bộ môn Mạng: chỉ thấy A", r.ok() && find(rowsM2, "gv.a@hcmute.edu.vn") && !find(rowsM2, "gv.c@hcmute.edu.vn"), rowsM2.map((x) => x.name).join(","));
ok("Quản lý bộ môn Mạng không mở được hồ sơ bộ môn khác cùng khoa", (await get(m, `/api/admin/profile?id=${uC.id}`)).status === 404);

// ---------- 5. Nhà phát triển ----------
for (const [p, label] of [["/api/admin/users", "danh sách giảng viên"], [`/api/admin/profile?id=${uA.id}`, "hồ sơ giảng viên"], ["/api/admin/publications", "công bố"], ["/api/admin/overview", "thống kê"], ["/api/admin/report", "báo cáo"], ["/api/admin/audit", "nhật ký"]]) {
  ok(`Nhà phát triển KHÔNG xem được ${label}`, (await get(dev, p)).status === 401);
}
ok("Nhà phát triển không xuất được CV giảng viên", (await dev.request.get(`${base}/api/export?userId=${uA.id}&format=pdf`)).status() === 401);
ok("Nhà phát triển không khoá/cấp quyền được", (await patch(dev, { id: uA.id, status: "locked" })).status() === 401);
const sys = await get(dev, "/api/admin/system");
const sysText = JSON.stringify(sys.json);
ok("Nhà phát triển xem được số liệu tổng theo trường (chỉ số lượng, không có tên/email)", sys.status === 200 && sys.json.schools?.[0]?.users >= 5 && !/gv\.|@/.test(sysText), sysText.slice(0, 140));
ok("Nhà phát triển quản lý được dữ liệu SJR dùng chung", (await get(dev, "/api/admin/sjr")).status === 200);
await dev.goto(`${base}/`, { waitUntil: "networkidle" });
ok("Nhà phát triển vào trang chủ thì chuyển tới mục Hệ thống", dev.url().includes("/admin") && dev.url().includes("tab=system"), dev.url());
const navDev = await dev.locator("aside").innerText();
ok("Sidebar nhà phát triển không có hồ sơ/xuất LLKH", navDev.includes("Hệ thống") && !navDev.includes("Hồ sơ khoa học") && !navDev.includes("Xuất LLKH"), navDev.replace(/\n/g, " | ").slice(0, 120));
await dev.screenshot({ path: "docs/screenshots/rbac-developer.png" });

// ---------- 6. Giảng viên thường & gỡ quyền ----------
ok("Giảng viên thường không gọi được API quản lý", (await get(a, "/api/admin/users")).status === 401 && (await get(a, "/api/admin/overview")).status === 401);
ok("Giảng viên không xuất được CV của người khác", (await a.request.get(`${base}/api/export?userId=${uB.id}&format=pdf`)).status() === 401);
r = await patch(admin, { id: uM.id, role: "user", confirmEmail: uM.email });
ok("Gỡ quyền quản lý đơn vị", r.ok());
ok("Sau khi gỡ, tài khoản không còn vào được API quản lý", (await get(m, "/api/admin/users")).status === 401);
const aud2 = (await get(admin, "/api/admin/audit")).json.items ?? [];
ok("Nhật ký ghi cấp và gỡ quyền quản lý đơn vị", aud2.some((x) => x.action === "role:→manager") && aud2.some((x) => x.action === "role:manager→user"));
const rowsAfter = (await get(admin, "/api/admin/users")).json.rows;
ok("Vẫn còn ít nhất một admin sau các thao tác", rowsAfter.some((x) => x.role === "admin"));

// ---------- 7. Cài đặt trường (khoa, bộ môn chuẩn, cơ quan chủ quản) ----------
const put = (p, data) => p.request.put(`${base}/api/admin/school`, { data });
const sch0 = (await get(admin, "/api/admin/school")).json;
ok("Admin đọc được cài đặt trường (mặc định chưa tuỳ chỉnh)", sch0.ministryCustomized === false && sch0.current.faculties.includes(FAC_IT) && sch0.agencies.length > 10);
ok("Quản lý đơn vị và nhà phát triển không đọc được cài đặt trường", (await get(m, "/api/admin/school")).status === 401 && (await get(dev, "/api/admin/school")).status === 401 && (await get(a, "/api/admin/school")).status === 401);
r = await put(admin, { faculties: sch0.current.faculties.filter((f) => f !== FAC_IT) });
ok("Không bỏ được khoa đang có giảng viên (422)", r.status() === 422);
r = await put(admin, { faculties: [...sch0.current.faculties, "Khoa Ngoại ngữ Thử"] });
ok("Thêm khoa mới", r.ok() && (await get(admin, "/api/admin/school")).json.current.faculties.includes("Khoa Ngoại ngữ Thử"));
r = await put(admin, { departments: { "Khoa không có": ["X"] } });
ok("Bộ môn của khoa không có trong danh sách bị từ chối (422)", r.status() === 422);
r = await put(admin, { departments: { [FAC_IT]: ["Bộ môn Mạng", "  bộ môn mạng ", "Bộ môn Hệ thống"] } });
const sch1 = (await get(admin, "/api/admin/school")).json;
ok("Lưu bộ môn chuẩn của khoa CNTT (bỏ trùng không phân biệt hoa thường)", r.ok() && JSON.stringify(sch1.current.departments[FAC_IT]) === JSON.stringify(["Bộ môn Mạng", "Bộ môn Hệ thống"]), JSON.stringify(sch1.current.departments));
ok("Cài đặt báo bộ môn đang dùng nhưng chưa có trong danh sách chuẩn (Phần mềm)", sch1.usage.unlisted.some((x) => x.faculty === FAC_IT && x.department === "Bộ môn Phần mềm"));
const curA = (await (await a.request.get(`${base}/api/profile`)).json()).profile;
const putDept = (page, cur, faculty, department) => page.request.put(`${base}/api/profile`, { data: { ...cur, basic: { ...cur.basic, faculty, department } } });
ok("Giảng viên đổi sang bộ môn không có trong danh sách chuẩn bị từ chối (422)", (await putDept(a, curA, FAC_IT, "Bộ môn Lạ")).status() === 422);
ok("Giảng viên chọn bộ môn trong danh sách chuẩn được lưu", (await putDept(a, curA, FAC_IT, "Bộ môn Hệ thống")).status() === 200);
const curC = (await (await c.request.get(`${base}/api/profile`)).json()).profile;
ok("Giá trị bộ môn cũ chưa có trong danh sách vẫn giữ được nếu không đổi", (await putDept(c, curC, FAC_IT, "Bộ môn Phần mềm")).status() === 200);
const curB = (await (await b.request.get(`${base}/api/profile`)).json()).profile;
ok("Khoa chưa có danh sách bộ môn thì vẫn nhập tự do", (await putDept(b, curB, FAC_ME, "Bộ môn gõ tự do")).status() === 200);
r = await patch(admin, { id: uM.id, role: "manager", scope: { faculty: "Khoa Ngoại ngữ Thử" }, confirmEmail: uM.email });
ok("Có thể giao quản lý cho khoa vừa thêm", r.ok());
await patch(admin, { id: uM.id, role: "user", confirmEmail: uM.email });
// Cơ quan chủ quản: tên trường không nhận ra sẽ dùng giá trị của trường
const pdfMinistry = async () => {
  const cur = (await (await c.request.get(`${base}/api/profile`)).json()).profile;
  await c.request.put(`${base}/api/profile`, { data: { ...cur, basic: { ...cur.basic, workUnit: "Cơ quan lạ không có trong danh bạ" } } });
  const x = await admin.request.get(`${base}/api/export?userId=${uC.id}&format=pdf`);
  const d = mupdf.Document.openDocument(await x.body(), "application/pdf");
  return d.loadPage(0).toStructuredText().asText();
};
ok("Mặc định: lý lịch dùng BỘ GIÁO DỤC VÀ ĐÀO TẠO", (await pdfMinistry()).includes("BỘ GIÁO DỤC VÀ ĐÀO TẠO"));
await put(admin, { ministry: "bộ công thương" });
const tMin = await pdfMinistry();
ok("Đổi cơ quan chủ quản của trường: lý lịch dùng BỘ CÔNG THƯƠNG", tMin.includes("BỘ CÔNG THƯƠNG") && !tMin.includes("BỘ GIÁO DỤC"));
await put(admin, { ministry: "" });
ok("Chọn “không có”: lý lịch bỏ dòng cơ quan chủ quản", !(await pdfMinistry()).includes("BỘ CÔNG THƯƠNG"));
await put(admin, { ministry: null });
ok("Quay về mặc định", (await pdfMinistry()).includes("BỘ GIÁO DỤC VÀ ĐÀO TẠO"));
const aud3 = (await get(admin, "/api/admin/audit")).json.items ?? [];
ok("Nhật ký ghi thay đổi cài đặt trường", aud3.some((x) => x.action === "school:update"));
// Giao diện
await admin.goto(`${base}/admin?tab=school`, { waitUntil: "networkidle" });
await admin.waitForSelector("text=Danh sách khoa");
ok("Admin thấy thẻ “Cài đặt trường” ở sidebar", (await admin.locator("aside").innerText()).includes("Cài đặt trường"));
await admin.screenshot({ path: "docs/screenshots/rbac-school-settings.png" });
await a.goto(`${base}/ho-so`, { waitUntil: "networkidle" });
await a.click('button:has-text("Chỉnh sửa")');
ok("Hồ sơ giảng viên khoa CNTT: Bộ môn là danh sách chọn", (await a.locator('div:has(> span:text-is("Bộ môn")) button[aria-haspopup="listbox"]').count()) === 1);
await b.goto(`${base}/ho-so`, { waitUntil: "networkidle" });
await b.click('button:has-text("Chỉnh sửa")');
ok("Hồ sơ giảng viên khoa Cơ khí (chưa có danh sách): Bộ môn vẫn nhập tự do", (await b.locator('div:has(> span:text-is("Bộ môn")) button[aria-haspopup="listbox"]').count()) === 0);

// ---------- 8. Hỗ trợ kỹ thuật tạm thời cho nhà phát triển ----------
const sup = (p, hours) => p.request.post(`${base}/api/admin/support`, { data: { hours } });
ok("Nhà phát triển không tự cấp quyền hỗ trợ cho mình (401)", (await sup(dev, 24)).status() === 401);
ok("Giảng viên/quản lý không cấp được quyền hỗ trợ", (await sup(a, 24)).status() === 401 && (await sup(m, 24)).status() === 401);
ok("Thời hạn không hợp lệ bị từ chối (0 và 100 giờ)", (await sup(admin, 0)).status() === 422 && (await sup(admin, 100)).status() === 422);
ok("Trước khi cấp: nhà phát triển vẫn bị chặn", (await get(dev, "/api/admin/users")).status === 401);
r = await sup(admin, 24);
ok("Admin trường cấp hỗ trợ 24 giờ", r.ok());
const sch2 = (await get(admin, "/api/admin/school")).json;
ok("Cài đặt trường hiện hỗ trợ đang bật, ghi người cấp", sch2.support?.active === true && sch2.support?.by === "thaitrungnho270306@gmail.com");
const devRows = await get(dev, "/api/admin/users");
ok("Đang được hỗ trợ: nhà phát triển xem được danh sách giảng viên", devRows.status === 200 && find(devRows.json.rows ?? [], "gv.a@hcmute.edu.vn") && !find(devRows.json.rows ?? [], "dev.test@hcmute.edu.vn"));
const devP = (await get(dev, `/api/admin/profile?id=${uA.id}`)).json;
const dbs = devP.profile?.basic ?? {};
ok("… nhưng hồ sơ bị ẩn thông tin cá nhân", devP.masked === true && !dbs.phoneMobile && !dbs.citizenId && !dbs.address && !dbs.birthDate);
const devEx = await dev.request.get(`${base}/api/export?userId=${uA.id}&format=pdf`);
const devDoc = mupdf.Document.openDocument(await devEx.body(), "application/pdf");
let devTxt = "";
for (let i = 0; i < devDoc.countPages(); i++) devTxt += devDoc.loadPage(i).toStructuredText().asText();
ok("… và PDF xuất cho nhà phát triển cũng không có điện thoại/địa chỉ", devEx.status() === 200 && !devTxt.includes("0912345678") && !devTxt.includes("Bí Mật"));
ok("Nhà phát triển vẫn không khoá/phân quyền/đọc nhật ký/cài đặt trường/tự gia hạn", (await patch(dev, { id: uA.id, status: "locked" })).status() === 401 && (await get(dev, "/api/admin/audit")).status === 401 && (await get(dev, "/api/admin/school")).status === 401 && (await sup(dev, 72)).status() === 401);
const aud4 = (await get(admin, "/api/admin/audit")).json.items ?? [];
ok("Nhật ký ghi: cấp hỗ trợ và mỗi lần nhà phát triển xem hồ sơ", aud4.some((x) => x.action === "support:grant") && aud4.some((x) => x.action === "view:profile" && x.actorEmail === "dev.test@hcmute.edu.vn"));
await dev.goto(`${base}/admin?tab=users`, { waitUntil: "networkidle" });
ok("Khi được hỗ trợ, sidebar nhà phát triển có thẻ “Người dùng & hồ sơ”", (await dev.locator("aside").innerText()).includes("Người dùng & hồ sơ"));
await dev.screenshot({ path: "docs/screenshots/rbac-support.png" });
r = await admin.request.delete(`${base}/api/admin/support`);
ok("Admin thu hồi hỗ trợ ngay", r.ok() && (await get(admin, "/api/admin/school")).json.support.active === false);
ok("Sau khi thu hồi: nhà phát triển lại bị chặn mọi dữ liệu giảng viên", (await get(dev, "/api/admin/users")).status === 401 && (await get(dev, `/api/admin/profile?id=${uA.id}`)).status === 401 && (await dev.request.get(`${base}/api/export?userId=${uA.id}&format=pdf`)).status() === 401);
ok("Nhật ký ghi thu hồi hỗ trợ", ((await get(admin, "/api/admin/audit")).json.items ?? []).some((x) => x.action === "support:revoke"));

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} đạt`);
process.exit(pass === results.length ? 0 : 1);
