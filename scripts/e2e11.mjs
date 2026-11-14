// Kiểm thử độ CHÍNH XÁC và TỐC ĐỘ của tra cứu Q (SJR trên R2): nhiều dạng tên, nhiều ISSN, chữ số kiểm tra ISSN, chọn năm gần nhất,
// gộp các lần đọc trùng, kiểm tra phiên song song, bộ nhớ đệm của trình duyệt.
// Cần: mock Supabase SẠCH, mock R2 (:54330) và app chạy với biến R2_* trỏ mock (xem e2e8.mjs), ALLOW_DEMO_LOGIN=1 ALLOW_DEMO_ADMIN=1.
// Dùng: node scripts/e2e11.mjs [url]
import { chromium } from "playwright";
import { buildShards, issnValid, extractIssns, titleVariants } from "../src/lib/sjr-parse.ts";

const base = process.argv[2] ?? "http://localhost:3000";
const r2 = "http://localhost:54330";
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(!!cond);
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
};
// ISSN hợp lệ từ 7 chữ số đầu
const mk = (seven) => {
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += Number(seven[i]) * (8 - i);
  const c = (11 - (sum % 11)) % 11;
  return seven + (c === 10 ? "X" : String(c));
};
const fmt = (i) => i.slice(0, 4) + "-" + i.slice(4);

// ---------- 1. Hàm thuần ----------
ok("issnValid: ISSN thật đúng chữ số kiểm tra (0028-0836 Nature, 0140-6736 Lancet)", issnValid("0028-0836") && issnValid("0140-6736"));
ok("issnValid: sai chữ số kiểm tra / sai dạng bị loại", !issnValid("0028-0837") && !issnValid("123") && issnValid("2434-561X"));
ok("extractIssns: nhiều ISSN trong một chuỗi", extractIssns("ISSN: 0028-0836 (print), 1476-4687 (online)").join() === "00280836,14764687");
ok("extractIssns: dạng liền không gạch", extractIssns("01406736").join() === "01406736");
ok("extractIssns: không bắt nhầm số dài hơn", extractIssns("123456789").length === 0);
ok("titleVariants: bỏ 'the' và phần trong ngoặc, chính xác nhất trước", titleVariants("The Lancet (London)").join("|") === "the lancet london|lancet london|the lancet|lancet");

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
const gv = await login("gv.q@hcmute.edu.vn", "GV Q");
const api = (p, m, u, data) => p.request.fetch(`${base}${u}`, { method: m, data });
const jn = (title, issn, best = "Q1", sjr = 1) => ({ title, issn, sjr, best, categories: [{ name: "Cat", q: best }], areas: ["A"] });

async function importYear(year, journals) {
  const shards = buildShards(year, journals);
  const names = Object.keys(shards);
  for (let i = 0; i < names.length; i += 200) {
    const batch = names.slice(i, i + 200);
    const r = await (await api(admin, "POST", "/api/admin/sjr/upload-urls", { year, files: batch.map((n) => ({ name: n, size: Buffer.byteLength(shards[n]) })) })).json();
    await Promise.all(batch.map((n) => fetch(r.urls[n], { method: "PUT", headers: { "Content-Type": "application/json" }, body: shards[n] })));
  }
  return api(admin, "POST", "/api/admin/sjr", { year, done: true, total: journals.length });
}
const lookup = async (q, who = gv) => (await api(who, "GET", `/api/sjr/lookup?${new URLSearchParams(q)}`)).json();

const I = {
  lancet: mk("0140673"),
  nature: mk("0028083"),
  natureE: mk("1476468"),
  prb: mk("1098012"),
  anA: mk("2000001"),
  anB: mk("2000002"),
  solo: mk("3000001"),
};
const j2024 = [
  jn("The Lancet", [I.lancet], "Q1", 50),
  jn("Nature (London)", [I.nature, I.natureE], "Q1", 20),
  jn("Physical Review B", [I.prb], "Q1"),
  jn("Annals (Series A)", [I.anA], "Q2"),
  jn("Annals (Series B)", [I.anB], "Q3"),
  jn("Solo Journal of Tests", [I.solo], "Q4"),
  jn("Noisbn Letters", [], "Q3"),
];
ok("Nạp năm 2024", (await importYear(2024, j2024)).ok());

// ---------- 2. Tên: nhiều dạng nhưng KHÔNG nhầm ----------
let l = await lookup({ title: "Lancet", year: "2024" });
ok("'Lancet' tìm ra 'The Lancet' (bỏ mạo từ)", l.found && l.journal.title === "The Lancet" && l.matchedBy === "title");
l = await lookup({ title: "THE  lancet", year: "2024" });
ok("'THE  lancet' khớp chính xác", l.found && l.journal.title === "The Lancet");
l = await lookup({ title: "Nature", year: "2024" });
ok("'Nature' tìm ra 'Nature (London)' (bỏ phần trong ngoặc)", l.found && l.journal.title === "Nature (London)");
l = await lookup({ title: "Nature (London)", year: "2024" });
ok("'Nature (London)' khớp chính xác", l.found && l.journal.title === "Nature (London)");
l = await lookup({ title: "Annals", year: "2024" });
ok("'Annals' nhập nhằng giữa 2 tạp chí → KHÔNG trả bừa (found=false)", l.found === false);
l = await lookup({ title: "Annals (Series B)", year: "2024" });
ok("'Annals (Series B)' vẫn tra đúng Q3", l.found && l.journal.best === "Q3");
l = await lookup({ title: "Physical Review", year: "2024" });
ok("'Physical Review' (không có tạp chí tên này) không nhầm sang tạp chí khác", l.found === false);
l = await lookup({ title: "noisbn letters", year: "2024" });
ok("Tạp chí không ISSN tra theo tên", l.found && l.journal.best === "Q3");

// ---------- 3. ISSN ----------
l = await lookup({ issn: `ISSN: ${fmt(I.nature)} (print), ${fmt(I.natureE)} (online)`, year: "2024" });
ok("Nhiều ISSN trong một ô: tìm ra tạp chí", l.found && l.journal.title === "Nature (London)" && l.matchedBy === "issn" && l.issnValid === true);
l = await lookup({ issn: fmt(I.natureE), year: "2024" });
ok("ISSN thứ hai (online) tra được", l.found && l.journal.title === "Nature (London)");
l = await lookup({ issn: I.lancet.toLowerCase(), title: "Tên hoàn toàn sai", year: "2024" });
ok("ISSN đúng thắng tên sai", l.found && l.journal.title === "The Lancet" && l.matchedBy === "issn");
l = await lookup({ issn: fmt(I.lancet).slice(0, 8) + (I.lancet[7] === "0" ? "1" : "0") });
ok("ISSN gõ sai chữ số cuối → không thấy và báo issnValid=false", l.found === false && l.issnValid === false);
l = await lookup({ issn: fmt(mk("9999999")), year: "2024" });
ok("ISSN đúng dạng nhưng không có trong SJR → issnValid=true, found=false", l.found === false && l.issnValid === true);
l = await lookup({ title: "Lancet" });
ok("Không nhập ISSN → issnValid không có", l.issnValid === undefined);

// ---------- 4. Chọn năm ----------
await importYear(2020, [jn("Year Test Journal", [I.solo], "Q4"), jn("Only Twenty", [mk("4000001")], "Q2")]);
await importYear(2022, [jn("Year Test Journal", [I.solo], "Q3")]);
const y = (year) => lookup({ issn: I.solo, ...(year ? { year } : {}) });
l = await y("2023");
ok("Năm 2023: cách đều 2022 và 2024 → chọn năm cũ hơn (2022 → Q3)", l.found && l.usedYear === 2022 && l.journal.best === "Q3", `usedYear=${l.usedYear} ${l.journal?.best}`);
l = await y("2025");
ok("Năm 2025 → năm gần nhất là 2024 (Q4)", l.found && l.usedYear === 2024 && l.journal.best === "Q4");
l = await y("2018");
ok("Năm 2018 → năm gần nhất là 2020 (Q4)", l.found && l.usedYear === 2020 && l.journal.best === "Q4");
l = await y("");
ok("Không có năm → dùng năm mới nhất (2024)", l.found && l.usedYear === 2024);
l = await lookup({ issn: fmt(mk("4000001")), year: "2024" });
ok("Có ở năm khác (chỉ 2020) → vẫn tìm thấy, ghi đúng năm dữ liệu", l.found && l.usedYear === 2020 && l.journal.best === "Q2");

// ---------- 5. Tốc độ & hành vi hệ thống ----------
const anon = await (await browser.newContext()).newPage();
ok("Chưa đăng nhập → 401", (await anon.request.get(`${base}/api/sjr/lookup?issn=${I.lancet}`)).status() === 401);
let res = await api(gv, "GET", `/api/sjr/lookup?issn=${I.lancet}&year=2024`);
ok("Kết quả tìm thấy cho trình duyệt nhớ 2 phút", (res.headers()["cache-control"] ?? "").includes("max-age=120"));
res = await api(gv, "GET", `/api/sjr/lookup?issn=${mk("9999998")}&year=2024`);
ok("Kết quả không thấy thì không nhớ (admin vừa nạp thêm sẽ thấy ngay)", (res.headers()["cache-control"] ?? "").includes("no-store"));
ok("Thiếu cả ISSN lẫn tên → 400", (await api(gv, "GET", "/api/sjr/lookup")).status() === 400);

// 30 yêu cầu đồng thời cùng tra một tạp chí chưa từng tra: chỉ đọc R2 vài lần (gộp), không phải 30 lần
const before = (await (await fetch(`${r2}/__files`)).json()).gets;
const target = fmt(I.anB);
const many = await Promise.all(Array.from({ length: 30 }, () => lookup({ issn: target, year: "2024" })));
const after = (await (await fetch(`${r2}/__files`)).json()).gets;
ok("30 lần tra đồng thời đều đúng", many.every((m) => m.found && m.journal.title === "Annals (Series B)"));
ok("…nhưng chỉ đọc R2 tối đa 2 lần (gộp yêu cầu trùng, không đọc 30 lần)", after - before <= 2, `đọc R2: ${after - before}`);
const before2 = (await (await fetch(`${r2}/__files`)).json()).gets;
for (let i = 0; i < 10; i++) await lookup({ issn: target, year: "2024" });
ok("Tra lặp lại: 0 lần đọc R2 (đã nhớ trong bộ nhớ máy chủ)", (await (await fetch(`${r2}/__files`)).json()).gets === before2);

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} bước đạt`);
process.exit(pass === results.length ? 0 : 1);
