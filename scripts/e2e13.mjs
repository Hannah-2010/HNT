// Kiểm thử XUẤT DỮ LIỆU của admin trường và quản lý đơn vị (trưởng khoa): CSV (danh sách, báo cáo, công bố), PDF, Word,
// phạm vi dữ liệu, ẩn thông tin cá nhân, nhật ký xuất, chặn giảng viên thường.
// Cần: app đang chạy + mock Supabase SẠCH, ALLOW_DEMO_LOGIN=1 ALLOW_DEMO_ADMIN=1, ADMIN_EMAILS có thaitrungnho270306@gmail.com.
// Dùng: node scripts/e2e13.mjs [url]
import { chromium } from "playwright";
import * as mupdf from "mupdf";
import mammoth from "mammoth";

const base = process.argv[2] ?? "http://localhost:3000";
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(!!cond);
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
};
const browser = await chromium.launch();
async function login(email, name) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${base}/login`);
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="email"]', email);
  await page.click('button:has-text("Vào bằng tài khoản thử")');
  await page.waitForLoadState("networkidle");
  return page;
}
const FAC_IT = "Khoa Công nghệ Thông tin";
const FAC_ME = "Khoa Cơ khí Chế tạo máy";
const year = String(new Date().getFullYear());
// Thông tin cá nhân xuất hiện trong lý lịch (mẫu Phụ lục III không có số CCCD nên không kiểm tra CCCD ở PDF/Word; CSV thì kiểm tra cả CCCD)
const PII = ["0912345678", "Bí Mật", "05/05/1985"];
const noPiiCsv = (t) => [...PII, "012345678901"].every((x) => !t.includes(x));
const pub = (id, title) => ({ id, kind: "journal", form: "Tạp chí trong nước", title, authors: "A", venue: "Tap chi", issn: "", doi: "", year, month: "2", note: "", verify: "", verifyUrl: "", url: "", fileId: "", fileName: "", quartile: "", quartileField: "", quartileYear: "", quartileSource: "" });

const admin = await login("thaitrungnho270306@gmail.com", "Trung Admin");
const a = await login("gv.xa@hcmute.edu.vn", "Giảng Viên XA");
const b = await login("gv.xb@hcmute.edu.vn", "Giảng Viên XB");
const m = await login("gv.xm@hcmute.edu.vn", "Trưởng Khoa XM");
async function fill(page, faculty, title) {
  const cur = (await (await page.request.get(`${base}/api/profile`)).json()).profile;
  const r = await page.request.put(`${base}/api/profile`, {
    data: { ...cur, basic: { ...cur.basic, faculty, department: "", birthDate: "1985-05-05", citizenId: "012345678901", phoneMobile: "0912345678", address: "12 Đường Bí Mật, Thủ Đức" }, publications: [pub(`p-${title}`, title)] },
  });
  return r.status();
}
ok("Tạo hồ sơ mẫu: A (CNTT), B (Cơ khí) có CCCD, điện thoại, địa chỉ", (await fill(a, FAC_IT, "Bai bao cua A")) === 200 && (await fill(b, FAC_ME, "Bai bao cua B")) === 200);
const rows = (await (await admin.request.get(`${base}/api/admin/users`)).json()).rows;
const uA = rows.find((r) => r.email === "gv.xa@hcmute.edu.vn");
const uB = rows.find((r) => r.email === "gv.xb@hcmute.edu.vn");
const uM = rows.find((r) => r.email === "gv.xm@hcmute.edu.vn");
const gr = await admin.request.patch(`${base}/api/admin/users`, { data: { id: uM.id, role: "manager", scope: { faculty: FAC_IT }, confirmEmail: uM.email } });
ok("Admin cấp quyền quản lý khoa CNTT cho trưởng khoa", gr.ok());

const text = async (p, path) => {
  const r = await p.request.get(`${base}${path}`);
  return { status: r.status(), type: r.headers()["content-type"] ?? "", disp: r.headers()["content-disposition"] ?? "", body: r.status() === 200 ? await r.text() : "" };
};
const pdfText = async (p, id) => {
  const r = await p.request.get(`${base}/api/export?userId=${id}&format=pdf`);
  if (r.status() !== 200) return { status: r.status(), t: "" };
  const d = mupdf.Document.openDocument(await r.body(), "application/pdf");
  let t = "";
  for (let i = 0; i < d.countPages(); i++) t += d.loadPage(i).toStructuredText().asText();
  return { status: 200, t };
};
const docxText = async (p, id) => {
  const r = await p.request.get(`${base}/api/export?userId=${id}&format=docx`);
  if (r.status() !== 200) return { status: r.status(), t: "", type: "" };
  return { status: 200, type: r.headers()["content-type"] ?? "", t: (await mammoth.extractRawText({ buffer: await r.body() })).value };
};
const noPii = (s) => PII.every((x) => !s.includes(x));

// ---------- Admin trường ----------
let x = await text(admin, "/api/admin/users?format=csv");
ok("Admin: CSV danh sách giảng viên tải được (UTF-8 có BOM, tên tệp .csv)", x.status === 200 && x.type.includes("text/csv") && x.disp.includes(".csv") && x.body.startsWith("﻿"));
ok("Admin: CSV có đủ giảng viên của trường (cả khoa CNTT và Cơ khí)", x.body.includes("Giảng Viên XA") && x.body.includes("Giảng Viên XB"));
ok("Admin: CSV danh sách KHÔNG có thông tin liên lạc/nhạy cảm (đúng thiết kế ghép cặp)", noPiiCsv(x.body));
x = await text(admin, `/api/admin/publications?format=csv`);
ok("Admin: CSV công bố tải được, có bài của cả hai khoa", x.status === 200 && x.type.includes("text/csv") && x.body.includes("Bai bao cua A") && x.body.includes("Bai bao cua B"));
x = await text(admin, `/api/admin/report?group=faculty&period=quarter&year=${year}&format=csv`);
ok("Admin: CSV báo cáo NCKH theo quý tải được", x.status === 200 && x.type.includes("text/csv") && x.body.length > 20, `${x.body.length} ký tự`);
x = await text(admin, `/api/admin/report?group=department&period=month&year=${year}&format=csv`);
ok("Admin: CSV báo cáo theo tháng/bộ môn tải được", x.status === 200 && x.type.includes("text/csv"));
let p = await pdfText(admin, uA.id);
ok("Admin: xuất PDF lý lịch giảng viên — đủ thông tin cá nhân", p.status === 200 && PII.every((s) => p.t.includes(s)));
let d = await docxText(admin, uA.id);
ok("Admin: xuất Word lý lịch giảng viên — đúng loại tệp, đủ thông tin cá nhân", d.status === 200 && d.type.includes("wordprocessingml") && PII.every((s) => d.t.includes(s)));
p = await pdfText(admin, uB.id);
ok("Admin: xuất được cả giảng viên khoa khác", p.status === 200 && p.t.includes("Giảng Viên XB"));

// ---------- Trưởng khoa (quản lý đơn vị) ----------
x = await text(m, "/api/admin/users?format=csv");
ok("Trưởng khoa: CSV danh sách tải được", x.status === 200 && x.type.includes("text/csv") && x.body.startsWith("﻿"));
ok("Trưởng khoa: CSV chỉ có giảng viên trong khoa mình (có A, KHÔNG có B)", x.body.includes("Giảng Viên XA") && !x.body.includes("Giảng Viên XB"));
x = await text(m, `/api/admin/publications?format=csv`);
ok("Trưởng khoa: CSV công bố chỉ gồm bài của khoa mình", x.status === 200 && x.body.includes("Bai bao cua A") && !x.body.includes("Bai bao cua B"));
x = await text(m, `/api/admin/report?group=faculty&period=quarter&year=${year}&format=csv`);
ok("Trưởng khoa: CSV báo cáo NCKH tải được, không có số liệu khoa khác", x.status === 200 && x.type.includes("text/csv") && !x.body.includes(FAC_ME));
p = await pdfText(m, uA.id);
ok("Trưởng khoa: xuất PDF giảng viên trong khoa — có tên, ẨN CCCD/điện thoại/địa chỉ", p.status === 200 && p.t.includes("Giảng Viên XA") && noPii(p.t));
d = await docxText(m, uA.id);
ok("Trưởng khoa: xuất Word giảng viên trong khoa — có tên, ẨN CCCD/điện thoại/địa chỉ", d.status === 200 && d.type.includes("wordprocessingml") && d.t.includes("Giảng Viên XA") && noPii(d.t));
ok("Trưởng khoa: không xuất được giảng viên khoa khác (PDF và Word)", (await pdfText(m, uB.id)).status === 404 && (await docxText(m, uB.id)).status === 404);
const ov = await m.request.get(`${base}/api/admin/overview?year=${year}&group=faculty`);
ok("Trưởng khoa: trang thống kê tải được", ov.status() === 200);

// ---------- Giảng viên thường & nhật ký ----------
ok("Giảng viên thường không tải được CSV quản trị (401)", (await a.request.get(`${base}/api/admin/users?format=csv`)).status() === 401 && (await a.request.get(`${base}/api/admin/publications?format=csv`)).status() === 401);
ok("Giảng viên thường không xuất được hồ sơ người khác (401)", (await a.request.get(`${base}/api/export?userId=${uB.id}&format=pdf`)).status() === 401);
const aud = (await (await admin.request.get(`${base}/api/admin/audit`)).json()).items ?? [];
ok("Nhật ký ghi lại các lần xuất (CSV danh sách, CSV công bố, CV Word)", ["export:users-csv", "export:publications-csv", "export:cv-docx"].every((act) => aud.some((e) => e.action === act)));

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} bước đạt`);
process.exit(pass === results.length ? 0 : 1);
