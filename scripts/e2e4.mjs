// Kiểm thử đợt chỉnh sửa 2: tự duyệt, quản lý quyền admin có xác nhận, SJR/Q1–Q4, PDF thật, xem trước CV, tìm công bố.
// Cần: app đang chạy (production) + mock Supabase + ALLOW_DEMO_ADMIN=1.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";

const base = process.argv[2] ?? "http://localhost:3000";
const results = [];
const ok = (n, c, x = "") => {
  results.push(!!c);
  console.log(`${c ? "PASS" : "FAIL"}  ${n}${x ? " — " + x : ""}`);
};
mkdirSync("docs/screenshots", { recursive: true });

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
const a = await login("gv.a@hcmute.edu.vn", "Giảng Viên A");
await login("gv.b@hcmute.edu.vn", "Giảng Viên B");

// ---------- 1. Không cần duyệt lần đầu ----------
ok("Tài khoản mới vào thẳng dashboard", a.url() === `${base}/`, a.url());
const me = await (await a.request.get(`${base}/api/profile`)).json();
ok("Tài khoản mới dùng được API ngay (approved)", me.user?.status === "approved");

const users = (await (await admin.request.get(`${base}/api/admin/users`)).json()).rows;
const uA = users.find((r) => r.email === "gv.a@hcmute.edu.vn");
const uB = users.find((r) => r.email === "gv.b@hcmute.edu.vn");
const uAdmin = users.find((r) => r.email === "thaitrungnho270306@gmail.com");
const patch = (page, data) => page.request.patch(`${base}/api/admin/users`, { data });

// ---------- 2. Quyền admin có bước xác nhận ----------
ok("Cấp admin thiếu xác nhận email bị từ chối", (await patch(admin, { id: uA.id, role: "admin" })).status() === 400);
ok("Cấp admin sai email xác nhận bị từ chối", (await patch(admin, { id: uA.id, role: "admin", confirmEmail: "khac@x.com" })).status() === 400);
ok("Cấp admin đúng email xác nhận thành công", (await patch(admin, { id: uA.id, role: "admin", confirmEmail: "GV.A@hcmute.edu.vn" })).ok());
const aAdmin = await login("gv.a@hcmute.edu.vn", "Giảng Viên A");
ok("Người được cấp thấy được API admin", (await aAdmin.request.get(`${base}/api/admin/overview`)).ok());
const nt = (await (await a.request.get(`${base}/api/notifications`)).json()).items;
ok("Người được cấp nhận thông báo", nt.some((n) => /quản trị/i.test(n.title + n.body)));
ok("Không tự gỡ quyền admin của chính mình", (await patch(aAdmin, { id: uA.id, role: "user", confirmEmail: "gv.a@hcmute.edu.vn" })).status() === 400);
ok("Không gỡ được admin thuộc ADMIN_EMAILS", (await patch(aAdmin, { id: uAdmin.id, role: "user", confirmEmail: "thaitrungnho270306@gmail.com" })).status() === 400);
ok("Chuyển quyền thiếu xác nhận bị từ chối", (await patch(aAdmin, { id: uB.id, transfer: true })).status() === 400);
const tr = await patch(aAdmin, { id: uB.id, transfer: true, confirmEmail: "gv.b@hcmute.edu.vn" });
ok("Chuyển quyền admin thành công", tr.ok());
const after = (await (await admin.request.get(`${base}/api/admin/users`)).json()).rows;
ok("Sau chuyển quyền: B là admin, A là giảng viên", after.find((r) => r.id === uB.id).role === "admin" && after.find((r) => r.id === uA.id).role === "user");
ok("Admin env tự chuyển quyền bị chặn (không tự gỡ được)", (await patch(admin, { id: uA.id, transfer: true, confirmEmail: "gv.a@hcmute.edu.vn" })).status() === 400);
ok("Admin env cấp lại quyền cho A", (await patch(admin, { id: uA.id, role: "admin", confirmEmail: "gv.a@hcmute.edu.vn" })).ok());
ok("Gỡ quyền admin của B có xác nhận", (await patch(admin, { id: uB.id, role: "user", confirmEmail: "gv.b@hcmute.edu.vn" })).ok());
ok("Gỡ quyền A", (await patch(admin, { id: uA.id, role: "user", confirmEmail: "gv.a@hcmute.edu.vn" })).ok());
await patch(admin, { id: uB.id, status: "locked" });
ok("Không cấp admin cho tài khoản đang bị khoá", (await patch(admin, { id: uB.id, role: "admin", confirmEmail: "gv.b@hcmute.edu.vn" })).status() === 400);
await patch(admin, { id: uB.id, status: "approved" });
const audit = (await (await admin.request.get(`${base}/api/admin/audit`)).json()).items;
ok("Nhật ký ghi thao tác đổi quyền", audit.some((x) => x.action.startsWith("role:")));

// ---------- 3. SJR: nạp dữ liệu, tra Q, gán Q, thống kê ----------
const csv = [
  "Rank;Sourceid;Title;Type;Issn;SJR;SJR Best Quartile;H index;Total Docs. (2024);Total Docs. (3years);Total Refs.;Total Cites (3years);Citable Docs. (3years);Cites / Doc. (2years);Ref. / Doc.;%Female;Overton;SDG;Country;Region;Publisher;Coverage;Categories;Areas",
  '1;12345;"CA - A Cancer Journal for Clinicians";journal;"00079235, 15424863";"145,004";Q1;223;47;137;4320;28123;100;"75,44";"91,92";"50,0";0;0;"United States";"Northern America";"Wiley-Blackwell";"1950-2024";"Hematology (Q1); Oncology (Q1)";"Medicine"',
  '2;23456;"Journal of Educational Technology";journal;"17604321, 25001234";"0,512";Q2;40;120;300;5000;800;250;"1,9";"40,1";"45,0";0;0;"Vietnam";"Asiatic Region";"Open Publisher";"2005-2024";"Computer Science Applications (Q2); Education (Q1); Software (Q3)";"Computer Science; Social Sciences"',
  '3;34567;"Tap chi Thu Nghiem HCMUTE";journal;"18590001";"0,101";Q4;3;80;230;2500;100;200;"0,3";"28,0";"0,0";0;0;"Vietnam";"Asiatic Region";"HCMUTE";"2006-2024";"Education (Q4)";"Social Sciences"',
].join("\n");
writeFileSync("docs/screenshots/sjr-fixture.csv", "﻿" + csv);

await admin.goto(`${base}/admin`);
await admin.click('aside a:has-text("Dữ liệu SJR")');
await admin.setInputFiles('input[type="file"]', "docs/screenshots/sjr-fixture.csv");
await admin.waitForSelector("text=Đọc được");
ok("Đọc tệp SCImago: nhận 3 tạp chí", (await admin.locator("text=/Đọc được\\s+3\\s+tạp chí/").count()) > 0);
await admin.screenshot({ path: "docs/screenshots/18-sjr-import.png", fullPage: true });
await admin.click('button:has-text("Nạp vào hệ thống")');
await admin.waitForSelector("text=/SJR\\s+\\d{4}\\s+·/", { timeout: 20000 });
const yrs = await (await admin.request.get(`${base}/api/admin/sjr`)).json();
ok("Dữ liệu SJR đã nạp: một hàng mỗi tạp chí (3 tạp chí → 3 hàng)", yrs.years.length === 1 && yrs.years[0].count === 3, JSON.stringify(yrs.years));

const L = async (qs) => (await (await a.request.get(`${base}/api/sjr/lookup?${qs}`)).json());
const l1 = await L("issn=1542-4863");
ok("Tra theo ISSN có gạch ngang → Q1", l1.found && l1.journal.best === "Q1", l1.journal?.title);
const l2 = await L("title=" + encodeURIComponent("Journal of Educational Technology"));
ok("Tra theo tên tạp chí → các chuyên ngành có Q riêng", l2.found && l2.journal.categories.some((c) => c.name === "Education" && c.q === "Q1") && l2.journal.categories.some((c) => c.name === "Software" && c.q === "Q3"));
const l3 = await L("issn=99999999&title=" + encodeURIComponent("Không có tạp chí này"));
ok("Không tìm thấy → found=false kèm liên kết SCImago", !l3.found && /scimagojr\.com/.test(l3.scimagoUrl));

// Gán Q: bài của A không có Q, có ISSN → admin chạy xác định
const profA = (await (await a.request.get(`${base}/api/profile`)).json()).profile;
const year = String(new Date().getFullYear());
const pub = (id, o) => ({ id, kind: "journal", form: "Tạp chí trong nước", title: `Bài ${id}`, authors: "A", venue: "", issn: "", doi: "", year, month: "2", note: "", verify: "", verifyUrl: "", ...o });
const putA = await a.request.put(`${base}/api/profile`, {
  data: {
    ...profA,
    publications: [
      pub("p-issn", { issn: "1859-0001", venue: "Tạp chí khác" }),
      pub("p-title", { venue: "Journal of Educational Technology" }),
      pub("p-none", { venue: "Tạp chí không có trong SJR", issn: "0000-0000" }),
      pub("p-manual", { venue: "CA - A Cancer Journal for Clinicians", quartile: "Q3", quartileField: "Tự chọn", quartileSource: "manual", quartileYear: year }),
      pub("p-bad", { quartile: "Q9" }),
    ].slice(0, 4),
  },
});
ok("Lưu công bố có trường quartile", putA.ok());
const badQ = await a.request.put(`${base}/api/profile`, { data: { ...profA, publications: [pub("x", { quartile: "Q9" })] } });
ok("Q không hợp lệ bị từ chối (422)", badQ.status() === 422);

const as = await (await admin.request.post(`${base}/api/admin/sjr/assign`, { data: {} })).json();
ok("Xác định Q hàng loạt: gán đúng 2 bài của A, bài không có trong SJR được báo không tìm thấy", as.assigned === 2 && as.notFound >= 1, JSON.stringify(as));
const pubs = (await (await a.request.get(`${base}/api/profile`)).json()).profile.publications;
const byId = Object.fromEntries(pubs.map((p) => [p.id, p]));
ok("Bài theo ISSN → Q4 (Education)", byId["p-issn"].quartile === "Q4" && byId["p-issn"].quartileSource === "scimago");
ok("Bài theo tên → lấy chuyên ngành có Q cao nhất (Q1 Education)", byId["p-title"].quartile === "Q1" && byId["p-title"].quartileField === "Education");
ok("Bài nhập tay Q3 không bị ghi đè", byId["p-manual"].quartile === "Q3" && byId["p-manual"].quartileSource === "manual");

const ov = await (await admin.request.get(`${base}/api/admin/overview`)).json();
const qmap = Object.fromEntries(ov.byQuartile.map((x) => [x.label, x.value]));
ok("Thống kê theo Q trong Admin: Q1=1, Q3=1, Q4=1, chưa xác định=1", qmap.Q1 === 1 && qmap.Q3 === 1 && qmap.Q4 === 1 && qmap["Chưa xác định"] === 1, JSON.stringify(qmap));
const lq1 = await (await admin.request.get(`${base}/api/admin/publications?quartile=Q1`)).json();
ok("Lọc danh sách công bố theo Q1", lq1.items.length === 1 && lq1.items[0].quartile === "Q1");
const rep = await (await admin.request.get(`${base}/api/admin/report?group=faculty&period=quarter&year=${year}`)).json();
ok("Báo cáo theo khoa có cột Q1–Q4", rep.rows.every((r) => Array.isArray(r.q) && r.q.length === 4) && rep.rows.reduce((s, r) => s + r.q[0], 0) === 1);
const repCsv = await (await admin.request.get(`${base}/api/admin/report?format=csv&year=${year}`)).text();
ok("CSV báo cáo có cột Q1..Q4", /Q1,"Q2","Q3","Q4"|"Q1","Q2","Q3","Q4"/.test(repCsv));

// ---------- 4. Tìm công bố theo tác giả / đơn vị / email ----------
const s1 = await a.request.get(`${base}/api/papers/search?author=${encodeURIComponent("Yann LeCun")}`);
const sj = await s1.json();
ok("Tìm theo tên tác giả (Crossref)", s1.ok() && sj.results.length > 0, `${sj.results?.length} kết quả`);
const s2 = await a.request.get(`${base}/api/papers/search?author=${encodeURIComponent("Nguyen")}&affiliation=${encodeURIComponent("Ho Chi Minh City University of Technology and Education")}`);
const s2j = await s2.json();
ok("Tìm theo tác giả + đơn vị công tác", s2.ok() && Array.isArray(s2j.results), `${s2j.results?.length} kết quả`);
ok("Email sai định dạng bị từ chối", (await a.request.get(`${base}/api/papers/search?email=abc`)).status() === 400);
const s3 = await a.request.get(`${base}/api/papers/search?email=${encodeURIComponent("khong.ton.tai.12345@example.org")}&author=${encodeURIComponent("Nguyen Van")}`);
ok("Tìm theo email (qua ORCID công khai) không lỗi, có ghi chú", s3.ok() && typeof (await s3.json()).note === "string");
ok("Thiếu tiêu chí bị từ chối", (await a.request.get(`${base}/api/papers/search`)).status() === 400);
const adm1 = await (await admin.request.get(`${base}/api/admin/publications?q=${encodeURIComponent("gv.a@hcmute.edu.vn")}`)).json();
ok("Admin tìm công bố theo email giảng viên", adm1.total >= 3);

// ---------- 5. PDF thật + xem trước ----------
const pdfRes = await a.request.get(`${base}/api/export?format=pdf&books=1&awards=1`);
const pdfBuf = await pdfRes.body();
ok("Xuất PDF phía server hợp lệ", pdfRes.ok() && pdfBuf.subarray(0, 4).toString() === "%PDF" && pdfBuf.length > 20000, `${pdfBuf.length} bytes`);
ok("PDF tải về (attachment .pdf)", /attachment; filename=".*\.pdf"/.test(pdfRes.headers()["content-disposition"] ?? ""));
const doc = await getDocumentProxy(new Uint8Array(pdfBuf));
const txt = (await extractText(doc, { mergePages: true })).text;
ok("PDF chứa đủ tiếng Việt có dấu (font nhúng)", /LÝ LỊCH KHOA HỌC/.test(txt) && /QUÁ TRÌNH ĐÀO TẠO/.test(txt) && /Giảng Viên A/.test(txt), txt.slice(0, 60).replace(/\s+/g, " "));
writeFileSync("docs/screenshots/LLKH-test.pdf", pdfBuf);
const otherPdf = await a.request.get(`${base}/api/export?format=pdf&userId=${uB.id}`);
ok("Giảng viên không tải được PDF của người khác", otherPdf.status() === 401);
const admPdf = await admin.request.get(`${base}/api/export?format=pdf&userId=${uA.id}&inline=1`);
ok("Admin tải PDF của giảng viên (xem trực tiếp được)", admPdf.ok() && /inline/.test(admPdf.headers()["content-disposition"] ?? ""));
const docx = await a.request.get(`${base}/api/export?format=docx`);
ok("Vẫn xuất được Word (.docx)", docx.ok() && (await docx.body()).subarray(0, 2).toString() === "PK");

// UI: nút mắt xem trước CV trong bảng admin
await admin.goto(`${base}/admin`);
await admin.waitForSelector("table tbody tr");
await admin.fill('input[aria-label="Tìm kiếm"]', "Giảng Viên A");
await admin.waitForTimeout(700);
ok("Hàng giảng viên có nút mắt + tải PDF + quyền admin", (await admin.locator('tr:has-text("Giảng Viên A") [title="Xem trước CV"]').count()) === 1 && (await admin.locator('tr:has-text("Giảng Viên A") a[title="Tải LLKH (PDF)"]').count()) === 1 && (await admin.locator('tr:has-text("Giảng Viên A") [title="Phân quyền"]').count()) === 1);
await admin.click('tr:has-text("Giảng Viên A") [title="Xem trước CV"]');
await admin.waitForSelector('iframe[title="Xem trước Lý lịch khoa học"]');
ok("Bấm mắt: xem trực tiếp CV (PDF) trong hộp thoại", (await admin.locator('iframe[title="Xem trước Lý lịch khoa học"]').getAttribute("src"))?.includes(`userId=${uA.id}`));
await admin.waitForTimeout(1500);
ok("Hộp thoại có nút Tải PDF", (await admin.locator('a:has-text("Tải PDF")').getAttribute("href"))?.includes("format=pdf"));
await admin.screenshot({ path: "docs/screenshots/19-admin-cv-preview.png" });
await admin.keyboard.press("Escape");
await admin.click('tr:has-text("Giảng Viên A") [title="Phân quyền"]');
await admin.waitForSelector("text=Để xác nhận, nhập lại email");
ok("Hộp thoại quyền admin yêu cầu nhập lại email", (await admin.locator('button:has-text("Xác nhận thay đổi")').isDisabled()) === true);
await admin.click('text=Cấp quyền admin trường'); // mặc định là “đặt làm quản lý đơn vị”, cần chọn khoa
await admin.fill('input[placeholder="email@…"]', "gv.a@hcmute.edu.vn");
ok("Nhập đúng email thì nút xác nhận mở", (await admin.locator('button:has-text("Xác nhận thay đổi")').isDisabled()) === false);
await admin.screenshot({ path: "docs/screenshots/20-admin-role-confirm.png" });
await admin.keyboard.press("Escape");

// UI: trang xuất CV hai cột
await a.goto(`${base}/xuat-cv`);
await a.waitForSelector('iframe[title="Xem trước Lý lịch khoa học"]');
await a.waitForTimeout(1500);
const left = await a.locator("text=1. Chọn loại export").boundingBox();
const prev = await a.locator('iframe[title="Xem trước Lý lịch khoa học"]').boundingBox();
ok("Xuất CV: mục 1 và bản xem trước song song (trái/phải)", left && prev && left.x < prev.x && Math.abs(left.y - prev.y) < 120, `trái x=${left?.x | 0}, phải x=${prev?.x | 0}`);
ok("Bản xem trước rộng hơn khung chọn loại", prev && prev.width > 560, `${prev?.width | 0}px`);
await a.screenshot({ path: "docs/screenshots/21-export-side-by-side.png", fullPage: true });

// Q hiển thị trong hồ sơ
await a.goto(`${base}/ho-so?tab=publications`);
await a.waitForSelector("text=Q (SJR)");
ok("Bảng công bố có cột Q (SJR) và nhãn Q1", (await a.locator('td:has-text("Q1")').count()) > 0);
await a.screenshot({ path: "docs/screenshots/22-publications-q.png", fullPage: true });

await admin.goto(`${base}/`);
await admin.waitForSelector("text=Công bố theo hạng Q");
await admin.waitForTimeout(1200);
await admin.screenshot({ path: "docs/screenshots/23-admin-q-chart.png", fullPage: true });
ok("Tổng quan admin có biểu đồ theo hạng Q", true);

await browser.close();
const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad}/${results.length} đạt`);
process.exit(bad ? 1 : 0);
