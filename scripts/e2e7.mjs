// Kiểm thử SJR bố cục mới (một hàng mỗi tạp chí) và nén dữ liệu cũ. Cần: app đang chạy với mock Supabase SẠCH,
// ALLOW_DEMO_LOGIN=1 ALLOW_DEMO_ADMIN=1 và ADMIN_EMAILS chứa thaitrungnho270306@gmail.com. Dùng: node scripts/e2e7.mjs [url]
import { chromium } from "playwright";
import { parseSjr, toIndexRows, journalKey } from "../src/lib/sjr-parse.ts";

const base = process.argv[2] ?? "http://localhost:3000";
const mock = "http://localhost:54321";
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(!!cond);
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
};

const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(`${base}/login`);
await page.fill('input[name="name"]', "Admin");
await page.fill('input[name="email"]', "thaitrungnho270306@gmail.com");
await page.click('button:has-text("Vào bằng tài khoản thử")');
await page.waitForLoadState("networkidle");

const api = (m, p, data) => page.request.fetch(`${base}${p}`, { method: m, data });
const importRows = (year, rows) => api("POST", "/api/admin/sjr", { year, rows, done: true, total: Object.keys(rows).length });
const lookup = async (q) => (await (await api("GET", `/api/sjr/lookup?${new URLSearchParams(q)}`)).json());
const years = async () => (await (await api("GET", "/api/admin/sjr")).json()).years;
const stats = async () => (await fetch(`${mock}/__stats`)).json();
const cat = (q) => [{ name: "Test", q }];
const j = (title, issn, best = "Q1") => ({ title, issn, year: 2023, sjr: 1, best, categories: cat(best), areas: ["Test"] });

// ---------- 1. Bố cục mới: một hàng mỗi tạp chí ----------
const csv = [
  "Rank;Sourceid;Title;Type;Issn;SJR;SJR Best Quartile;H index;Total Docs. (2024);Areas;Categories",
  '1;1;"Alpha Journal";journal;"11111111, 22222222";2,5;Q1;50;100;"Engineering";"Software (Q1)"',
  '2;2;"Beta Review";journal;"33333333";1,2;Q2;20;50;"Engineering";"Hardware (Q2)"',
  '3;3;"Gamma Letters";journal;;0,5;Q3;5;20;"Physics";"Optics (Q3)"',
].join("\n");
const parsed = parseSjr(csv);
ok("Đọc được tệp mẫu 3 tạp chí", !parsed.error && parsed.journals.length === 3, parsed.error ?? "");
const rows = toIndexRows(2024, parsed.journals);
ok("Bố cục mới: đúng 3 hàng (mỗi tạp chí một hàng, không lặp theo ISSN/tên)", Object.keys(rows).length === 3, Object.keys(rows).join(" | "));
ok("Khoá = ISSN đầu tiên; không có ISSN thì theo tên chuẩn hoá", rows["2024:11111111"] && rows["2024:33333333"] && rows["2024:t:gamma letters"]);
ok("Hàng có trường t (tên chuẩn hoá) và i2 (ISSN thứ hai)", rows["2024:11111111"].t === "alpha journal" && rows["2024:11111111"].i2 === "22222222" && !("i2" in rows["2024:33333333"]));
ok("journalKey khớp khoá hàng", journalKey(2024, ["11111111", "22222222"], "Alpha Journal") === "2024:11111111");
let r = await importRows(2024, rows);
ok("Nạp bố cục mới qua API", r.ok());
ok("Số mục của năm = số tạp chí (3)", (await years()).find((y) => y.year === 2024)?.count === 3);
let l = await lookup({ issn: "1111-1111", year: "2024" });
ok("Tra theo ISSN đầu (có gạch)", l.found && l.journal.title === "Alpha Journal" && l.journal.best === "Q1");
l = await lookup({ issn: "2222-2222", year: "2024" });
ok("Tra theo ISSN thứ hai (qua trường i2)", l.found && l.journal.title === "Alpha Journal");
l = await lookup({ title: "ALPHA   journal", year: "2024" });
ok("Tra theo tên (không phân biệt hoa thường/khoảng trắng, qua trường t)", l.found && l.journal.title === "Alpha Journal");
l = await lookup({ title: "Gamma Letters", year: "2024" });
ok("Tra tạp chí không có ISSN theo tên (khoá chính)", l.found && l.journal.title === "Gamma Letters" && l.journal.best === "Q3");
l = await lookup({ issn: "9999-9999", title: "Không có thật", year: "2024" });
ok("Không có trong dữ liệu → found=false", l.found === false);

// ---------- 2. Dữ liệu cũ (mỗi ISSN và mỗi tên một hàng) + nén ----------
const A = j("Alpha Legacy", ["77777771", "77777772"]);
const B = j("Beta Legacy", ["77777773"], "Q2");
const C = j("Gamma Legacy", [], "Q3");
const D = j("Delta Shared", ["88888881", "88888882"], "Q1"); // dùng chung ISSN 88888882 với E
const E = j("Epsilon Shared", ["88888882", "88888883"], "Q4");
const old = {
  "2023:77777771": A, "2023:77777772": A, "2023:t:alpha legacy": A,
  "2023:77777773": B, "2023:t:beta legacy": B,
  "2023:t:gamma legacy": C,
  "2023:88888881": D, "2023:88888882": D, "2023:t:delta shared": D,
};
// E ghi đè hàng 88888882 của D (đúng như dữ liệu cũ khi hai tạp chí trùng ISSN)
Object.assign(old, { "2023:88888882": E, "2023:88888883": E, "2023:t:epsilon shared": E });
r = await importRows(2023, old);
const before = (await years()).find((y) => y.year === 2023)?.count;
ok("Nạp dữ liệu cũ: 11 hàng cho 5 tạp chí", r.ok() && before === 11, `count=${before}`);
l = await lookup({ issn: "7777-7772", year: "2023" });
ok("Trước khi nén: tra theo ISSN thứ hai vẫn được (hàng riêng)", l.found && l.journal.title === "Alpha Legacy");

const runCompact = async (year) => {
  let after = "";
  let removed = 0;
  let scanned = 0;
  let calls = 0;
  for (;;) {
    const res = await api("POST", "/api/admin/sjr/compact", { year, after, removedSoFar: removed });
    if (!res.ok()) return { error: await res.text() };
    const d = await res.json();
    removed += d.removed;
    scanned += d.scanned;
    calls++;
    if (!d.next) return { removed, scanned, calls };
    after = d.next;
  }
};
const c1 = await runCompact(2023);
const after1 = (await years()).find((y) => y.year === 2023)?.count;
ok("Nén xong: còn 5 hàng (mỗi tạp chí một hàng), xoá 6 hàng thừa", !c1.error && c1.removed === 6 && after1 === 5, JSON.stringify({ ...c1, after: after1 }));
l = await lookup({ issn: "7777-7771", year: "2023" });
ok("Sau nén: Alpha tra theo ISSN đầu", l.found && l.journal.title === "Alpha Legacy");
l = await lookup({ issn: "7777-7772", year: "2023" });
ok("Sau nén: Alpha tra theo ISSN thứ hai (qua i2)", l.found && l.journal.title === "Alpha Legacy");
l = await lookup({ title: "Alpha Legacy", year: "2023" });
ok("Sau nén: Alpha tra theo tên (qua t)", l.found && l.journal.title === "Alpha Legacy");
l = await lookup({ title: "Beta Legacy", year: "2023" });
ok("Sau nén: Beta tra theo tên, giữ đúng Q2", l.found && l.journal.best === "Q2");
l = await lookup({ title: "Gamma Legacy", year: "2023" });
ok("Sau nén: tạp chí không ISSN vẫn tra được theo tên, giữ đúng Q3", l.found && l.journal.best === "Q3");
l = await lookup({ title: "Epsilon Shared", year: "2023" });
ok("Sau nén: Epsilon (chung ISSN với Delta) tra theo tên", l.found && l.journal.title === "Epsilon Shared" && l.journal.best === "Q4");
l = await lookup({ issn: "8888-8883", year: "2023" });
ok("Sau nén: Epsilon tra theo ISSN thứ hai", l.found && l.journal.title === "Epsilon Shared");
l = await lookup({ title: "Delta Shared", year: "2023" });
ok("Hai tạp chí dùng chung ISSN: Delta KHÔNG bị mất (vẫn tra được theo tên và ISSN riêng)", l.found && l.journal.title === "Delta Shared");
l = await lookup({ issn: "8888-8881", year: "2023" });
ok("… và tra Delta theo ISSN đầu của nó", l.found && l.journal.title === "Delta Shared");

const c2 = await runCompact(2023);
ok("Chạy nén lần 2: không xoá thêm gì (idempotent)", !c2.error && c2.removed === 0 && (await years()).find((y) => y.year === 2023)?.count === 5, JSON.stringify(c2));

// ---------- 3. Nhiều trang (con trỏ) ----------
const many = {};
for (let i = 0; i < 3200; i++) {
  const id = String(10000000 + i);
  const jj = j(`Journal ${i}`, [id, String(20000000 + i)]);
  many[`2022:${id}`] = jj;
  many[`2022:${20000000 + i}`] = jj;
  many[`2022:t:journal ${i}`] = jj;
}
const keys = Object.keys(many);
for (let i = 0; i < keys.length; i += 3000) await importRows(2022, Object.fromEntries(keys.slice(i, i + 3000).map((k) => [k, many[k]])));
const beforeMany = (await years()).find((y) => y.year === 2022)?.count;
const cm = await runCompact(2022);
const afterMany = (await years()).find((y) => y.year === 2022)?.count;
ok("Nén năm lớn (9.600 hàng → 3.200 tạp chí) qua nhiều trang", beforeMany === 9600 && afterMany === 3200 && cm.calls >= 6 && cm.removed === 6400, JSON.stringify({ beforeMany, afterMany, ...cm }));
l = await lookup({ issn: "2000-3199", year: "2022" });
ok("Sau nén năm lớn: tra tạp chí cuối theo ISSN thứ hai", l.found && l.journal.title === "Journal 3199");

// ---------- 4. Quyền ----------
// ---------- 5. Kiểm tra sức khoẻ ----------
const hr = await fetch(`${base}/api/health`);
const hj = await hr.json();
ok("/api/health công khai, trả ok và loại cơ sở dữ liệu, không lộ dữ liệu", hr.status === 200 && hj.ok === true && hj.db === "supabase" && Object.keys(hj).length === 3, JSON.stringify(hj));

const g = await browser.newContext();
const gp = await g.newPage();
await gp.goto(`${base}/login`);
await gp.fill('input[name="name"]', "GV");
await gp.fill('input[name="email"]', "gv.sjr@hcmute.edu.vn");
await gp.click('button:has-text("Vào bằng tài khoản thử")');
await gp.waitForLoadState("networkidle");
ok("Giảng viên thường không nén được dữ liệu SJR (401)", (await gp.request.post(`${base}/api/admin/sjr/compact`, { data: { year: 2023 } })).status() === 401);
ok("Năm không hợp lệ bị từ chối (400)", (await api("POST", "/api/admin/sjr/compact", { year: 1900 })).status() === 400);
const aud = (await (await api("GET", "/api/admin/audit")).json()).items ?? [];
ok("Nhật ký ghi việc nén SJR", aud.some((x) => x.action === "sjr:compact"));
console.log("mock stats:", JSON.stringify((await stats()).counts));

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} đạt`);
process.exit(pass === results.length ? 0 : 1);
