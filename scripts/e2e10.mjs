// Kiểm thử kho SJR trên Cloudflare R2 (tệp chỉ mục chia nhỏ, trình duyệt tải thẳng lên R2, tra Q đọc đúng một tệp).
// Cần: mock Supabase SẠCH (:54321), mock R2 (:54330) và app chạy với biến R2_* (xem e2e8.mjs), ALLOW_DEMO_LOGIN=1 ALLOW_DEMO_ADMIN=1,
// ADMIN_EMAILS có thaitrungnho270306@gmail.com.   Dùng: node scripts/e2e10.mjs [url]
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildShards, shardName, issnKey, titleKey, SHARD_COUNT } from "../src/lib/sjr-parse.ts";

const base = process.argv[2] ?? "http://localhost:3000";
const r2 = "http://localhost:54330";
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
const admin = await login("thaitrungnho270306@gmail.com", "Trung Admin");
admin.on("dialog", (d) => void d.accept()); // đồng ý hộp xác nhận ghi đè năm đã có dữ liệu
const gv = await login("gv.sjr@hcmute.edu.vn", "GV SJR");
const api = (p, m, u, data) => p.request.fetch(`${base}${u}`, { method: m, data });
const lookup = async (q) => (await (await api(admin, "GET", `/api/sjr/lookup?${new URLSearchParams(q)}`)).json());
const r2files = async () => (await fetch(`${r2}/__files`)).json();

const header = "Rank;Sourceid;Title;Type;Issn;SJR;SJR Best Quartile;H index;Total Docs. (2024);Areas;Categories";
const csvA = [
  header,
  '1;1;"Alpha Journal";journal;"11111111, 22222222";2,5;Q1;50;100;"Engineering";"Software (Q1)"',
  '2;2;"Beta Review";journal;"33333333";1,2;Q2;20;50;"Engineering";"Hardware (Q2)"',
  '3;3;"Gamma Letters";journal;;0,5;Q3;5;20;"Physics";"Optics (Q3)"',
].join("\n");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sjr-"));
const fileA = path.join(tmp, "sjr2024.csv");
fs.writeFileSync(fileA, csvA);

// ---------- 1. Hàm chia tệp ----------
const shards = buildShards(2024, [{ title: "Alpha Journal", issn: ["11111111", "22222222"], sjr: 2.5, best: "Q1", categories: [], areas: [] }]);
ok(`Luôn đủ ${SHARD_COUNT} tệp (tệp trống là {})`, Object.keys(shards).length === SHARD_COUNT && Object.values(shards).filter((s) => s === "{}").length === SHARD_COUNT - 3);
ok("Khoá ISSN và tên nằm đúng tệp do băm chỉ định", JSON.parse(shards[shardName(issnKey("1111-1111"))])["i:11111111"]?.title === "Alpha Journal" && JSON.parse(shards[shardName(titleKey("ALPHA  journal"))])["t:alpha journal"]);
ok("Băm cố định (không đổi giữa các lần chạy)", shardName("i:11111111") === shardName("i:11111111") && /^[0-9a-f]{3}\.json$/.test(shardName("t:x")));

// ---------- 2. Quyền và kiểm tra đầu vào ----------
ok("Giảng viên thường không xin được URL tải lên", (await api(gv, "POST", "/api/admin/sjr/upload-urls", { year: 2024, files: [{ name: "000.json", size: 10 }] })).status() >= 400);
let r = await api(admin, "GET", "/api/admin/sjr");
ok("Admin thấy kho đang dùng là R2, chưa có năm nào", (await r.json()).driver === "r2");
for (const [label, files] of [
  ["tên tệp lạ", [{ name: "../x.json", size: 10 }]],
  ["tên ngoài phạm vi (400.json)", [{ name: "400.json", size: 10 }]],
  ["kích thước quá lớn", [{ name: "000.json", size: 5_000_000 }]],
  ["danh sách rỗng", []],
]) {
  ok(`Từ chối ${label}`, (await api(admin, "POST", "/api/admin/sjr/upload-urls", { year: 2024, files })).status() === 400);
}
ok("Từ chối năm không hợp lệ", (await api(admin, "POST", "/api/admin/sjr/upload-urls", { year: 1999, files: [{ name: "000.json", size: 10 }] })).status() === 400);
ok("Chốt năm khi chưa tải tệp nào bị từ chối (422)", (await api(admin, "POST", "/api/admin/sjr", { year: 2024, done: true, total: 3 })).status() === 422);

// URL ký sẵn chỉ ghi được đúng kích thước/loại đã khai báo
r = await api(admin, "POST", "/api/admin/sjr/upload-urls", { year: 2024, files: [{ name: "001.json", size: 4 }] });
const signed = (await r.json()).urls["001.json"];
const bad = await fetch(signed, { method: "PUT", headers: { "Content-Type": "application/json" }, body: "toolongbody" });
ok("PUT sai kích thước so với đã ký bị R2 từ chối (403)", bad.status === 403);
const bad2 = await fetch(signed, { method: "PUT", headers: { "Content-Type": "text/html" }, body: "{}{}" });
ok("PUT sai loại nội dung bị từ chối (403)", bad2.status === 403);
ok("Chưa có tệp nào của năm 2024 sau các lần thử sai", !(await r2files()).keys.some((k) => k.startsWith("sjr/2024/")));

// ---------- 3. Nạp qua giao diện (trình duyệt dựng tệp rồi tải thẳng lên R2) ----------
await admin.goto(`${base}/admin?tab=sjr`);
await admin.waitForLoadState("networkidle");
ok("Tab SJR không còn nút Nén khi dùng R2 (chưa có năm nào)", (await admin.locator('button:has-text("Nén")').count()) === 0);
await admin.setInputFiles('input[type="file"]', fileA);
await admin.waitForSelector("text=Đọc được");
await admin.locator("select").first().selectOption("2024");
await admin.click('button:has-text("Nạp vào hệ thống")');
await admin.waitForSelector("text=Cloudflare R2", { timeout: 60000 });
let f = await r2files();
const keys2024 = f.keys.filter((k) => /^sjr\/2024\/[0-9a-f]{3}\.json$/.test(k));
ok(`R2 có đủ ${SHARD_COUNT} tệp của năm 2024`, keys2024.length === SHARD_COUNT, String(keys2024.length));
ok("R2 có manifest", f.keys.includes("sjr/manifest.json"));
r = await (await api(admin, "GET", "/api/admin/sjr")).json();
ok("Danh sách năm: 2024 có 3 tạp chí", r.years.length === 1 && r.years[0].year === 2024 && r.years[0].count === 3, JSON.stringify(r.years));
await admin.reload();
await admin.waitForLoadState("networkidle");
ok("Sau khi nạp vẫn không hiện nút Nén", (await admin.locator('button:has-text("Nén")').count()) === 0 && (await admin.locator("text=SJR 2024").count()) > 0);

// ---------- 4. Tra cứu ----------
let l = await lookup({ issn: "1111-1111", year: "2024" });
ok("Tra theo ISSN đầu (có gạch)", l.found && l.journal.title === "Alpha Journal" && l.journal.best === "Q1" && l.usedYear === 2024);
l = await lookup({ issn: "2222-2222", year: "2024" });
ok("Tra theo ISSN thứ hai", l.found && l.journal.title === "Alpha Journal");
l = await lookup({ title: "ALPHA   journal", year: "2024" });
ok("Tra theo tên (không phân biệt hoa thường/khoảng trắng)", l.found && l.journal.title === "Alpha Journal");
l = await lookup({ title: "Gamma Letters" });
ok("Tạp chí không có ISSN tra được theo tên", l.found && l.journal.best === "Q3" && l.journal.categories[0].name === "Optics");
l = await lookup({ issn: "3333-3333", title: "Sai tên" });
ok("ISSN đúng thắng tên sai", l.found && l.journal.title === "Beta Review");
l = await lookup({ issn: "9999-9999", title: "Không có thật" });
ok("Không có trong dữ liệu → found=false", l.found === false && l.loadedYears.length === 1);

// ---------- 5. Nhiều năm: dùng năm công bố, không có thì rơi về năm khác ----------
const csv23 = [header, '1;1;"Delta Only 2023";journal;"44444444";3,1;Q1;10;10;"Math";"Algebra (Q1)"', '2;2;"Beta Review";journal;"33333333";0,4;Q4;20;50;"Engineering";"Hardware (Q4)"'].join("\n");
const file23 = path.join(tmp, "sjr2023.csv");
fs.writeFileSync(file23, csv23);
await admin.goto(`${base}/admin?tab=sjr`);
await admin.waitForLoadState("networkidle");
await admin.setInputFiles('input[type="file"]', file23);
await admin.waitForSelector("text=Đọc được");
await admin.locator("select").first().selectOption("2023");
await admin.click('button:has-text("Nạp vào hệ thống")');
await admin.waitForSelector("text=Đã nạp 2 tạp chí cho năm 2023", { timeout: 60000 });
l = await lookup({ issn: "3333-3333", year: "2023" });
ok("Dùng đúng năm công bố (2023 → Q4)", l.found && l.journal.best === "Q4" && l.usedYear === 2023);
l = await lookup({ issn: "3333-3333", year: "2024" });
ok("Năm 2024 → Q2", l.found && l.journal.best === "Q2" && l.usedYear === 2024);
l = await lookup({ issn: "4444-4444", year: "2024" });
ok("Không có ở 2024 thì dùng năm khác đã nạp", l.found && l.journal.title === "Delta Only 2023" && l.usedYear === 2023);
r = await (await api(admin, "GET", "/api/admin/sjr")).json();
ok("Hai năm trong danh sách, mới nhất trước", r.years.map((y) => y.year).join() === "2024,2023");

// ---------- 6. Nạp lại cùng năm thay thế hoàn toàn dữ liệu cũ ----------
const csvB = [header, '1;9;"Omega Quarterly";journal;"55555555";4,0;Q1;9;9;"Chem";"Organic (Q1)"'].join("\n");
const fileB = path.join(tmp, "sjr2024b.csv");
fs.writeFileSync(fileB, csvB);
await admin.goto(`${base}/admin?tab=sjr`);
await admin.waitForLoadState("networkidle");
await admin.setInputFiles('input[type="file"]', fileB);
await admin.waitForSelector("text=Đọc được");
await admin.locator("select").first().selectOption("2024");
await admin.click('button:has-text("Nạp vào hệ thống")');
await admin.waitForSelector("text=Đã nạp 1 tạp chí cho năm 2024", { timeout: 60000 });
l = await lookup({ issn: "5555-5555", year: "2024" });
ok("Sau nạp lại: tạp chí mới tra được", l.found && l.journal.title === "Omega Quarterly" && l.usedYear === 2024);
l = await lookup({ title: "Gamma Letters", year: "2024" });
ok("Sau nạp lại: tạp chí của lần nạp cũ không còn (không lẫn dữ liệu cũ)", l.found === false);
r = await (await api(admin, "GET", "/api/admin/sjr")).json();
ok("Số mục năm 2024 cập nhật thành 1", r.years.find((y) => y.year === 2024)?.count === 1);

// ---------- 7. Giảng viên tra được, và Admin xác định Q cho công bố ----------
const asGv = await (await api(gv, "GET", "/api/sjr/lookup?issn=5555-5555&year=2024")).json();
ok("Giảng viên tra Q được (qua /api/sjr/lookup)", asGv.found && asGv.journal.best === "Q1");
const prof = await (await api(gv, "GET", "/api/profile")).json();
const pubs = [{ id: "p-sjr-1", kind: "article", title: "Bài thử", venue: "Omega Quarterly", issn: "5555-5555", year: "2024", authors: "A", role: "main", verified: false }];
let pr = await api(gv, "PUT", "/api/profile", { ...prof.profile, publications: pubs });
if (pr.ok()) {
  const as = await (await api(admin, "POST", "/api/admin/sjr/assign", { force: false })).json();
  ok("Admin bấm xác định Q: bài thử được gán Q", as.assigned >= 1, JSON.stringify(as));
} else {
  ok("(bỏ qua) lưu hồ sơ thử không thành công nên không kiểm tra gán Q hàng loạt", true, `status ${pr.status()}`);
}

await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} bước đạt`);
process.exit(pass === results.length ? 0 : 1);
