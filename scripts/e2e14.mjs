// Kiểm thử SAO LƯU lên Google Drive (máy chủ giả lập scripts/mock-drive.mjs) và công cụ khôi phục.
// Cần: mock Supabase SẠCH (:54321), mock Drive (:54340) và app chạy với:
//   CRON_SECRET=test-cron-secret GOOGLE_DRIVE_CLIENT_ID=mock-client GOOGLE_DRIVE_CLIENT_SECRET=mock-secret GOOGLE_DRIVE_REFRESH_TOKEN=mock-refresh
//   GOOGLE_TOKEN_URL=http://localhost:54340/token GOOGLE_DRIVE_API=http://localhost:54340/drive/v3 GOOGLE_DRIVE_UPLOAD=http://localhost:54340/upload/drive/v3
//   BACKUP_KEEP=2 BACKUP_PDF_PER_RUN=2  (R2_* để trống: PDF nằm ở kho Supabase giả lập) + ALLOW_DEMO_LOGIN=1 ALLOW_DEMO_ADMIN=1, ADMIN_EMAILS có admin thử.
// Dùng: node --env-file=.env.local scripts/e2e14.mjs [url]   (--env-file chỉ để lấy ADMIN_EMAILS; không in giá trị nào)
import { chromium } from "playwright";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { decryptBackup, encryptBackup, isEncryptedBackup } from "../src/lib/backup-crypto.ts";

const base = process.argv[2] ?? "http://localhost:3000";
const drive = "http://localhost:54340";
const SECRET = "test-cron-secret";
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(!!cond);
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
};
const adminEmail = (process.env.ADMIN_EMAILS ?? "").split(",")[0].trim();

const browser = await chromium.launch();
async function login(email, name) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`${base}/login`);
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="email"]', email);
  await page.click('button:has-text("Vào bằng tài khoản thử")');
  await page.waitForLoadState("networkidle");
  return page;
}
const admin = await login(adminEmail, "Admin Sao Luu");
const gv1 = await login("gv.bk1@hcmute.edu.vn", "GV Sao Luu 1");
const gv2 = await login("gv.bk2@hcmute.edu.vn", "GV Sao Luu 2");
const cron = (part, headers = { authorization: `Bearer ${SECRET}` }) => fetch(`${base}/api/cron/backup?part=${part}`, { headers });
const state = async () => (await fetch(`${drive}/__state`)).json();
const fileBytes = async (id) => Buffer.from(await (await fetch(`${drive}/__file?id=${id}`)).arrayBuffer());

// ---------- 1. Bảo vệ đường dẫn ----------
ok("Không có khoá → 401", (await cron("db", {})).status === 401);
ok("Sai khoá → 401", (await cron("db", { authorization: "Bearer sai-khoa" })).status === 401);
ok("Khoá cùng độ dài nhưng sai → 401 (so sánh an toàn)", (await cron("db", { authorization: `Bearer ${"x".repeat(SECRET.length)}` })).status === 401);
ok("Phiên đăng nhập admin KHÔNG thay được khoá lịch (không dùng cookie)", (await admin.request.get(`${base}/api/cron/backup?part=db`)).status() === 401);
ok("Giảng viên thường cũng bị chặn", (await gv1.request.get(`${base}/api/cron/backup?part=pdf`)).status() === 401);

// ---------- 2. Dữ liệu hồ sơ mẫu có thông tin cá nhân + file PDF ----------
const pdf = (n) => Buffer.from(`%PDF-1.4\n% file thu ${n}\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n`);
async function attach(page, n) {
  const buf = pdf(n);
  const sign = await (await page.request.post(`${base}/api/files`, { data: { name: `b${n}.pdf`, size: buf.length, type: "application/pdf" } })).json();
  const up = await page.request.put(sign.uploadUrl, { multipart: { cacheControl: "3600", "": { name: `b${n}.pdf`, mimeType: "application/pdf", buffer: buf } } });
  return { path: sign.path, ok: up.ok(), buf };
}
const pubOf = (id, fileId) => ({ id, kind: "journal", form: "Tạp chí trong nước", title: `Bai ${id}`, authors: "A", venue: "", issn: "", doi: "", year: String(new Date().getFullYear()), month: "2", note: "", verify: "", verifyUrl: "", url: "", fileId, fileName: "b.pdf", quartile: "", quartileField: "", quartileYear: "", quartileSource: "" });
async function save(page, pubs, phone) {
  const cur = (await (await page.request.get(`${base}/api/profile`)).json()).profile;
  return (await page.request.put(`${base}/api/profile`, { data: { ...cur, basic: { ...cur.basic, fullName: cur.basic.fullName, phoneMobile: phone, citizenId: "012345678901", address: "12 Duong Bi Mat" }, publications: pubs } })).status();
}
const f1 = await attach(gv1, 1);
const f2 = await attach(gv1, 2);
ok("Tải 2 file PDF của GV1 lên kho", f1.ok && f2.ok);
ok("Lưu hồ sơ GV1 (có CCCD, điện thoại, địa chỉ, 2 PDF) và GV2", (await save(gv1, [pubOf("p1", f1.path), pubOf("p2", f2.path)], "0912345678")) === 200 && (await save(gv2, [], "0987654321")) === 200);

// ---------- 3. Sao lưu dữ liệu ----------
let r = await cron("db");
let j = await r.json();
ok("Sao lưu dữ liệu thành công (200, ok)", r.status === 200 && j.ok === true, j.error ?? j.name);
let st = await state();
const dbFiles = st.files.filter((f) => f.name.startsWith("llkh-du-lieu-"));
ok("Tạo cấu trúc LLKH-backup/du-lieu và có 1 tệp dữ liệu .json", st.files.some((f) => f.name === "LLKH-backup") && st.files.some((f) => f.name === "du-lieu") && dbFiles.length === 1 && dbFiles[0].name.endsWith(".json"));
const snap = JSON.parse((await fileBytes(dbFiles[0].id)).toString("utf8"));
const emails = snap.users.map((u) => u.email);
ok("Nội dung: đúng định dạng, có đủ tài khoản (GV1, GV2…) và hồ sơ", snap.format === "llkh-backup/1" && ["gv.bk1@hcmute.edu.vn", "gv.bk2@hcmute.edu.vn"].every((e) => emails.includes(e)) && snap.counts.users === snap.users.length && snap.counts.profiles >= 2);
const p1 = Object.values(snap.profiles).find((p) => p.basic.email === "gv.bk1@hcmute.edu.vn");
ok("Hồ sơ trong bản sao lưu ĐẦY ĐỦ (CCCD, điện thoại, địa chỉ, 2 công bố có PDF)", p1.basic.citizenId === "012345678901" && p1.basic.phoneMobile === "0912345678" && p1.basic.address.includes("Bi Mat") && p1.publications.length === 2 && p1.publications[0].fileId === f1.path);
ok("Bản sao lưu có kèm cài đặt, thông báo, nhật ký (đủ các bảng)", "settings" in snap && Array.isArray(snap.notifications) && Array.isArray(snap.audit));
const aud = (await (await admin.request.get(`${base}/api/admin/audit`)).json()).items ?? [];
ok("Nhật ký bảo mật có dòng backup:db (admin thấy)", aud.some((e) => e.action === "backup:db" && e.actorEmail === "he-thong@sao-luu"));

// Xoay vòng: BACKUP_KEEP=2 → chạy thêm 2 lần, chỉ còn 2 bản mới nhất
await new Promise((x) => setTimeout(x, 1100));
await cron("db");
await new Promise((x) => setTimeout(x, 1100));
const r3 = await cron("db");
const j3 = await r3.json();
st = await state();
const after = st.files.filter((f) => f.name.startsWith("llkh-du-lieu-")).map((f) => f.name).sort();
ok("Xoay vòng: chạy 3 lần nhưng chỉ giữ 2 bản mới nhất (BACKUP_KEEP=2)", after.length === 2 && j3.deleted === 1 && !after.includes(dbFiles[0].name) && after.includes(j3.name), after.join(" | "));

// ---------- 4. Sao lưu file PDF (tăng dần) ----------
r = await cron("pdf");
j = await r.json();
ok("PDF lần 1: tải lên 2 file (đúng giới hạn 2 file/lần), không còn chờ", r.status === 200 && j.referenced === 2 && j.uploaded === 2 && j.remaining === 0, JSON.stringify(j));
st = await state();
const pdfFiles = st.files.filter((f) => f.name.endsWith(".pdf"));
const byName = Object.fromEntries(pdfFiles.map((f) => [f.name, f]));
const n1 = f1.path.replace("/", "__");
ok("Tên tệp trên Drive = <userId>__<tên>.pdf, nằm trong thư mục file-pdf", !!byName[n1] && st.files.some((f) => f.name === "file-pdf"));
ok("Nội dung PDF trên Drive TRÙNG TỪNG BYTE với file gốc", (await fileBytes(byName[n1].id)).equals(f1.buf) && (await fileBytes(byName[f2.path.replace("/", "__")].id)).equals(f2.buf));
r = await cron("pdf");
j = await r.json();
ok("PDF lần 2 (không có gì mới): tải lên 0 file, không trùng lặp", j.uploaded === 0 && j.alreadyOnDrive === 2 && (await state()).files.filter((f) => f.name.endsWith(".pdf")).length === 2, JSON.stringify(j));

// 3 file mới, giới hạn 2/lần → 2 lần chạy mới xong
const f3 = await attach(gv2, 3), f4 = await attach(gv2, 4), f5 = await attach(gv2, 5);
await save(gv2, [pubOf("p3", f3.path), pubOf("p4", f4.path), pubOf("p5", f5.path)], "0987654321");
j = await (await cron("pdf")).json();
ok("3 file mới, giới hạn 2/lần: lần này tải 2, còn chờ 1", j.uploaded === 2 && j.remaining === 1, JSON.stringify(j));
j = await (await cron("pdf")).json();
ok("Lần kế tiếp tải nốt file còn lại — tổng 5 file PDF, không thiếu", j.uploaded === 1 && j.remaining === 0 && (await state()).files.filter((f) => f.name.endsWith(".pdf")).length === 5, JSON.stringify(j));

// Hồ sơ tham chiếu file đã mất trong kho: ghi nhận, không làm hỏng cả đợt
await save(gv2, [pubOf("p3", f3.path), pubOf("p6", "khong-ton-tai/khong-co-file.pdf")], "0987654321");
j = await (await cron("pdf")).json();
ok("File tham chiếu nhưng không còn trong kho: đếm vào 'missing', đợt vẫn thành công", j.ok === true && j.missing === 1, JSON.stringify(j));

// ---------- 5. Lỗi Drive ----------
await fetch(`${drive}/__fail?n=3`, { method: "POST" }); // 3 yêu cầu tải lên liên tiếp lỗi 500 (hết 3 lần thử)
r = await cron("db");
j = await r.json();
ok("Drive lỗi 500: trả 502 kèm thông báo, KHÔNG làm sập app", r.status === 502 && j.ok === false && !!j.error);
const aud2 = (await (await admin.request.get(`${base}/api/admin/audit`)).json()).items ?? [];
ok("Lỗi được ghi nhật ký (backup:fail) để admin biết", aud2.some((e) => e.action === "backup:fail"));
st = await state();
ok("Khi tải lên lỗi thì KHÔNG xoá bản sao lưu cũ (an toàn dữ liệu)", st.files.filter((f) => f.name.startsWith("llkh-du-lieu-")).length === 2);
await fetch(`${drive}/__revoke`, { method: "POST" });
const rr = await cron("db");
const rj = await rr.json();
await new Promise((x) => setTimeout(x, 100));
ok("Refresh token bị thu hồi: báo rõ nguyên nhân, hướng dẫn cấp lại", rr.status === 502 && rj.error.includes("google-drive-auth"), rj.error?.slice(0, 80));
await fetch(`${drive}/__revoke?off=1`, { method: "POST" });
ok("Sau khi khôi phục quyền, sao lưu chạy lại bình thường", (await cron("db")).status === 200);

// ---------- 6. Mã hoá tuỳ chọn ----------
const sample = Buffer.from(JSON.stringify({ x: "Nguyễn Văn A", cccd: "012345678901" }));
const enc = encryptBackup(sample, "mat-khau-thu");
ok("Mã hoá: bản mã khác bản gốc, không lộ nội dung, nhận diện được", isEncryptedBackup(enc) && !enc.includes("012345678901") && !enc.toString("latin1").includes("Nguy"));
ok("Giải mã đúng mật khẩu ra nguyên bản", decryptBackup(enc, "mat-khau-thu").equals(sample));
let wrong = "";
try { decryptBackup(enc, "sai"); } catch (e) { wrong = e.message; }
ok("Sai mật khẩu bị từ chối (không trả dữ liệu rác)", wrong.includes("Sai mật khẩu"));
const tampered = Buffer.from(enc); tampered[tampered.length - 1] ^= 1;
let tamper = "";
try { decryptBackup(tampered, "mat-khau-thu"); } catch (e) { tamper = e.message; }
ok("Tệp bị sửa dù 1 bit cũng bị phát hiện", tamper.length > 0);
ok("Hai lần mã hoá cùng dữ liệu cho kết quả khác nhau (salt/iv ngẫu nhiên)", !encryptBackup(sample, "mat-khau-thu").equals(enc));

// ---------- 7. Khôi phục ----------
const tmp = mkdtempSync(path.join(os.tmpdir(), "llkh-restore-"));
const latest = (await state()).files.filter((f) => f.name.startsWith("llkh-du-lieu-")).sort((a, b) => b.name.localeCompare(a.name))[0];
const plain = await fileBytes(latest.id);
const fPlain = path.join(tmp, "sao-luu.json");
const fEnc = path.join(tmp, "sao-luu.json.enc");
writeFileSync(fPlain, plain);
writeFileSync(fEnc, encryptBackup(plain, "mat-khau-thu"));
const run = (args, env = {}) => spawnSync(process.execPath, ["scripts/restore-backup.mjs", ...args], { env: { ...process.env, ...env }, encoding: "utf8" });
let out = run([fPlain]);
ok("Khôi phục (xem trước): in số dòng từng bảng, KHÔNG ghi gì", out.status === 0 && out.stdout.includes("users") && out.stdout.includes("Chỉ xem trước") && !out.stdout.includes("012345678901") && !out.stdout.includes("0912345678"));
out = run([fEnc]);
ok("Tệp mã hoá mà thiếu mật khẩu: từ chối rõ ràng", out.status === 2 && out.stderr.includes("passphrase"));
out = run([fEnc, "--passphrase=sai"]);
ok("Tệp mã hoá mà sai mật khẩu: báo lỗi", out.status !== 0);
out = run([fEnc, "--passphrase=mat-khau-thu"]);
ok("Tệp mã hoá + đúng mật khẩu: đọc được", out.status === 0 && out.stdout.includes("users"));
const empty = path.join(tmp, "rong.json");
writeFileSync(empty, JSON.stringify({ format: "llkh-backup/1", exportedAt: "x", users: [], profiles: {} }));
out = run([empty, "--apply"]);
ok("Bản sao lưu không có tài khoản nào: từ chối khôi phục (chống ghi đè bằng bản rỗng)", out.status === 3);
// Khôi phục thật vào một Supabase giả lập KHÁC (đang chạy ở :54322)
let targetOk = false;
try { targetOk = (await fetch("http://localhost:54322/__stats")).ok; } catch { /* không có mock đích */ }
if (targetOk) {
  out = run([fPlain, "--apply"], { SUPABASE_URL: "http://localhost:54322", SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key" });
  const stats = await (await fetch("http://localhost:54322/__stats")).json();
  ok("Khôi phục thật vào Supabase trống: ghi đủ tài khoản và hồ sơ", out.status === 0 && stats.counts.users === snap.users.length && stats.counts.profiles >= 2, JSON.stringify(stats.counts));
  const before = stats.counts.users;
  out = run([fPlain, "--apply"], { SUPABASE_URL: "http://localhost:54322", SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key" });
  ok("Chạy khôi phục lần 2 không nhân đôi dữ liệu (ghi theo id)", out.status === 0 && (await (await fetch("http://localhost:54322/__stats")).json()).counts.users === before);
} else {
  ok("(bỏ qua) chưa dựng mock Supabase đích :54322 nên không kiểm thử khôi phục thật", true);
}
rmSync(tmp, { recursive: true, force: true });

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} bước đạt`);
process.exit(pass === results.length ? 0 : 1);
