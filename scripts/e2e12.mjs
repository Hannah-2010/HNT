// Kiểm thử tính năng NẠP NHIỀU TỆP SJR một lượt (giao diện admin, kho R2).
// Cần: mock Supabase SẠCH, mock R2 (:54330) và app chạy với biến R2_* trỏ mock (xem e2e8.mjs), ALLOW_DEMO_LOGIN=1 ALLOW_DEMO_ADMIN=1,
// ADMIN_EMAILS có thaitrungnho270306@gmail.com.   Dùng: node scripts/e2e12.mjs [url]
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const base = process.argv[2] ?? "http://localhost:3000";
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(!!cond);
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sjr-multi-"));
const HEAD_NO_YEAR = "Rank;Sourceid;Title;Type;Issn;SJR;SJR Best Quartile;H index;Areas;Categories";
const HEAD_YEAR = (y) => `Rank;Sourceid;Title;Type;Issn;SJR;SJR Best Quartile;H index;Total Docs. (${y});Areas;Categories`;
const row = (i, title, issn, q, withDocs) =>
  withDocs ? `${i};${i};"${title}";journal;"${issn}";1,5;${q};10;99;"Eng";"Cat (${q})"` : `${i};${i};"${title}";journal;"${issn}";1,5;${q};10;"Eng";"Cat (${q})"`;
const write = (name, text) => {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, text);
  return p;
};
const f21 = write("scimagojr 2021.csv", [HEAD_NO_YEAR, row(1, "Journal Twenty One", "21212121", "Q1", false)].join("\n"));
const f22 = write("scimago-data.csv", [HEAD_YEAR(2022), row(1, "Journal Twenty Two", "22222222", "Q2", true), row(2, "Journal Twenty Two B", "22222223", "Q3", true)].join("\n"));
const fMy = write("mystery.csv", [HEAD_NO_YEAR, row(1, "Journal Mystery", "20202020", "Q4", false)].join("\n"));
const fBad = write("bad.csv", "xin chao day khong phai CSV SCImago");

const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(`${base}/login`);
await page.fill('input[name="name"]', "Admin");
await page.fill('input[name="email"]', "thaitrungnho270306@gmail.com");
await page.click('button:has-text("Vào bằng tài khoản thử")');
await page.waitForLoadState("networkidle");
const api = (m, u) => page.request.fetch(`${base}${u}`, { method: m });
const lookup = async (q) => (await (await api("GET", `/api/sjr/lookup?${new URLSearchParams(q)}`)).json());
const rowOf = (name) => page.locator(`div.rounded-lg:has(p:text-is("${name}"))`);
const importBtn = page.locator('button:has-text("Nạp vào hệ thống")');

await page.goto(`${base}/admin?tab=sjr`);
await page.waitForLoadState("networkidle");
ok("Ô chọn tệp cho phép chọn nhiều tệp", (await page.locator('input[type="file"]').getAttribute("multiple")) !== null);

// ---------- 1. Chọn 4 tệp cùng lúc ----------
await page.setInputFiles('input[type="file"]', [f21, f22, fMy, fBad]);
await page.waitForSelector('p:text-is("bad.csv")');
ok("Hiện đủ 4 dòng tệp", (await page.locator("div.rounded-lg:has(p.truncate)").count()) === 4);
ok("Tự nhận năm từ TÊN tệp (scimagojr 2021.csv → 2021)", (await rowOf("scimagojr 2021.csv").locator("select").inputValue()) === "2021");
ok("Tự nhận năm từ TIÊU ĐỀ cột (Total Docs. (2022) → 2022)", (await rowOf("scimago-data.csv").locator("select").inputValue()) === "2022");
ok("Tệp không có thông tin năm → để trống, yêu cầu chọn", (await rowOf("mystery.csv").locator("select").inputValue()) === "" && (await rowOf("mystery.csv").locator("text=Chọn năm của dữ liệu").count()) > 0);
ok("Tệp không đúng định dạng → báo lỗi ngay", (await rowOf("bad.csv").locator('[role="alert"]').count()) > 0);
ok("Đếm đúng số tạp chí của từng tệp", (await rowOf("scimago-data.csv").locator("text=/Đọc được\\s+2\\s+tạp chí/").count()) > 0);
ok("Nút nạp đang khoá khi còn tệp lỗi/thiếu năm", await importBtn.isDisabled());

await page.click('button[aria-label="Bỏ tệp bad.csv"]');
ok("Bỏ được tệp lỗi", (await page.locator("div.rounded-lg:has(p.truncate)").count()) === 3);
ok("Vẫn khoá vì mystery.csv chưa có năm", await importBtn.isDisabled());
await rowOf("mystery.csv").locator("select").selectOption("2021");
ok("Chọn trùng năm với tệp khác → cảnh báo và vẫn khoá", (await page.locator("text=Trùng năm với tệp khác").count()) >= 1 && (await importBtn.isDisabled()));
await rowOf("mystery.csv").locator("select").selectOption("2020");
ok("Chọn năm 2020 hợp lệ → mở khoá nút nạp (3 tệp)", !(await importBtn.isDisabled()) && (await importBtn.innerText()).includes("3 tệp"));

// ---------- 2. Nạp cả 3 ----------
await importBtn.click();
await page.waitForSelector("text=Hoàn tất: đã nạp 3 năm dữ liệu SJR", { timeout: 120000 });
const yrs = (await (await api("GET", "/api/admin/sjr")).json()).years;
ok("Danh sách năm: 2022, 2021, 2020 với đúng số tạp chí", yrs.map((y) => `${y.year}:${y.count}`).join() === "2022:2,2021:1,2020:1", JSON.stringify(yrs));
ok("Sau khi nạp xong, danh sách tệp chờ được dọn sạch", (await page.locator("div.rounded-lg:has(p.truncate)").count()) === 0);
let l = await lookup({ issn: "2121-2121", year: "2021" });
ok("Tra được tạp chí năm 2021 (năm lấy từ tên tệp)", l.found && l.usedYear === 2021 && l.journal.best === "Q1");
l = await lookup({ issn: "2222-2223", year: "2022" });
ok("Tra được tạp chí thứ hai của tệp năm 2022", l.found && l.usedYear === 2022 && l.journal.best === "Q3");
l = await lookup({ issn: "2020-2020", year: "2020" });
ok("Tra được tạp chí năm 2020 (năm do người dùng chọn)", l.found && l.usedYear === 2020 && l.journal.best === "Q4");

// ---------- 3. Ghi đè có xác nhận ----------
const f21b = write("sjr_2021_moi.csv", [HEAD_NO_YEAR, row(1, "Journal Replaced", "21219999", "Q2", false)].join("\n"));
await page.setInputFiles('input[type="file"]', f21b);
await page.waitForSelector('p:text-is("sjr_2021_moi.csv")');
ok("Năm đã có dữ liệu → hiện cảnh báo sẽ bị thay thế", (await rowOf("sjr_2021_moi.csv").locator("text=/Năm 2021 đã có 1 mục/").count()) > 0);
let msg = "";
page.once("dialog", (d) => {
  msg = d.message();
  void d.dismiss();
});
await importBtn.click();
await page.waitForTimeout(500);
ok("Hộp xác nhận nêu đúng năm và cảnh báo THAY THẾ", msg.includes("2021") && msg.includes("THAY THẾ"), msg);
l = await lookup({ issn: "2121-2121", year: "2021" });
ok("Bấm Huỷ → dữ liệu cũ vẫn nguyên", l.found && l.journal.title === "Journal Twenty One");
page.once("dialog", (d) => void d.accept());
await importBtn.click();
await page.waitForSelector("text=Đã nạp 1 tạp chí cho năm 2021", { timeout: 60000 });
l = await lookup({ issn: "2121-9999", year: "2021" });
ok("Đồng ý → tạp chí mới có mặt", l.found && l.journal.title === "Journal Replaced");
l = await lookup({ issn: "2121-2121", year: "2021" });
ok("…và tạp chí của lần nạp cũ không còn (thay thế hoàn toàn)", l.found === false || l.usedYear !== 2021);
ok("Các năm khác không bị ảnh hưởng", (await lookup({ issn: "2222-2222", year: "2022" })).found);

await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} bước đạt`);
process.exit(pass === results.length ? 0 : 1);
