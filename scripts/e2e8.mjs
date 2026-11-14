// Kiểm thử kho file PDF trên Cloudflare R2 (dùng máy chủ giả lập tự kiểm tra chữ ký như R2 thật).
// Cần: mock Supabase SẠCH (:54321), mock R2 (:54330) và app chạy với
//   R2_ACCOUNT_ID=test R2_ACCESS_KEY_ID=MOCKKEY123 R2_SECRET_ACCESS_KEY=mock-secret/key+value R2_BUCKET=papers-test R2_ENDPOINT=http://localhost:54330
//   ALLOW_DEMO_LOGIN=1 ALLOW_DEMO_ADMIN=1 (ADMIN_EMAILS có thaitrungnho270306@gmail.com).   Dùng: node scripts/e2e8.mjs [url]
import { chromium } from "playwright";
import { presignUrl } from "../src/lib/sigv4.ts";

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
const a = await login("gv.pdf@hcmute.edu.vn", "GV PDF");
const b = await login("gv.other@hcmute.edu.vn", "GV Khác");
const admin = await login("thaitrungnho270306@gmail.com", "Trung Admin");
const me = (await (await a.request.get(`${base}/api/profile`)).json()).user;

const pdfBytes = (n) => {
  const head = "%PDF-1.4\n% e2e8 fake file\n";
  return head + "x".repeat(Math.max(0, n - head.length));
};
const sign = (a2, data) => a2.request.post(`${base}/api/files`, { data });
const files = async () => (await fetch(`${r2}/__files`)).json();

// ---------- 1. Xin URL tải lên ----------
const body = pdfBytes(5000);
let r = await sign(a, { name: "bai-bao.pdf", size: body.length, type: "application/pdf" });
const info = await r.json();
ok("Xin URL tải lên: kho là R2, URL trỏ tới R2 và đường dẫn theo mã người dùng", r.ok() && info.driver === "r2" && info.mode === "remote" && info.uploadUrl.startsWith(`${r2}/papers-test/${me.id}/`) && info.path.startsWith(`${me.id}/`), info.path ?? JSON.stringify(info));
ok("URL tải lên có chữ ký ký kèm loại và kích thước file (SignedHeaders)", /X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost/.test(info.uploadUrl) && /X-Amz-Expires=900/.test(info.uploadUrl));

// ---------- 2. Tải lên từ TRÌNH DUYỆT (qua CORS, giống thực tế) ----------
const upload = (page, url, content, type = "application/pdf") =>
  page.evaluate(async ({ url, content, type }) => {
    try {
      const res = await fetch(url, { method: "PUT", headers: { "Content-Type": type }, body: new Blob([content]) });
      return res.status;
    } catch (e) {
      return `lỗi: ${e.message}`;
    }
  }, { url, content, type });
const st = await upload(a, info.uploadUrl, body);
ok("Trình duyệt tải thẳng lên R2 thành công (CORS + chữ ký hợp lệ)", st === 200, String(st));
ok("R2 đã lưu đúng file", (await files()).keys.includes(info.path));

// ---------- 3. Gắn vào công bố rồi xem lại ----------
const cur = (await (await a.request.get(`${base}/api/profile`)).json()).profile;
const pub = (i, extra = {}) => ({ id: `p${i}`, kind: "journal", form: "Tạp chí trong nước", title: `Bài ${i}`, authors: "A", venue: "", issn: "", doi: "", year: "2025", month: "3", note: "", verify: "", verifyUrl: "", ...extra });
r = await a.request.put(`${base}/api/profile`, { data: { ...cur, publications: [pub(1, { fileId: info.path, fileName: "bai-bao.pdf" })] } });
ok("Lưu công bố có đính kèm PDF", r.ok());
const view = await a.request.get(`${base}/api/files?path=${encodeURIComponent(info.path)}`, { maxRedirects: 0 });
const loc = view.headers()["location"] ?? "";
ok("Chủ file xem file: được chuyển hướng (302) tới URL ký sẵn của R2", view.status() === 302 && loc.startsWith(`${r2}/papers-test/${info.path}`) && /X-Amz-Expires=120/.test(loc), `${view.status()}`);
const got = await fetch(loc);
const text = await got.text();
ok("Mở URL ký sẵn: đúng nội dung, hiển thị trực tiếp dạng PDF", got.status === 200 && text === body && got.headers.get("content-type") === "application/pdf" && got.headers.get("content-disposition") === "inline", got.headers.get("content-type") ?? "");
ok("Giảng viên khác KHÔNG xem được file (403)", (await b.request.get(`${base}/api/files?path=${encodeURIComponent(info.path)}`, { maxRedirects: 0 })).status() === 403);
ok("Admin trường xem được file của giảng viên cùng trường (302)", (await admin.request.get(`${base}/api/files?path=${encodeURIComponent(info.path)}`, { maxRedirects: 0 })).status() === 302);
ok("Người chưa đăng nhập không xem được (401)", (await fetch(`${base}/api/files?path=${encodeURIComponent(info.path)}`, { redirect: "manual" })).status === 401);

// ---------- 4. Bị từ chối đúng ----------
const mk = async (size) => (await (await sign(a, { name: "x.pdf", size, type: "application/pdf" })).json());
let i2 = await mk(1000);
ok("Khai báo 1000 byte nhưng tải 2000 byte → R2 từ chối (chữ ký kèm kích thước)", (await upload(a, i2.uploadUrl, pdfBytes(2000))) === 403);
ok("… và lỗi khi tải ít hơn khai báo", (await upload(a, i2.uploadUrl, pdfBytes(500))) === 403);
i2 = await mk(1000);
ok("Gửi sai loại file (không phải application/pdf) → R2 từ chối", (await upload(a, i2.uploadUrl, pdfBytes(1000), "text/html")) === 403);
i2 = await mk(1000);
ok("Sửa đường dẫn trong URL đã ký → R2 từ chối", (await upload(a, i2.uploadUrl.replace(".pdf?", "x.pdf?"), pdfBytes(1000))) === 403);
r = await sign(a, { name: "lon.pdf", size: 11 * 1024 * 1024, type: "application/pdf" });
ok("Khai báo file lớn hơn 10MB bị máy chủ từ chối ngay (400)", r.status() === 400, (await r.json()).error);
ok("Khai báo kích thước 0 bị từ chối (400)", (await sign(a, { name: "x.pdf", size: 0, type: "application/pdf" })).status() === 400);
ok("Không phải file PDF bị từ chối (400)", (await sign(a, { name: "x.exe", size: 100, type: "application/octet-stream" })).status() === 400);
ok("Chưa đăng nhập không xin được URL tải lên (401)", (await fetch(`${base}/api/files`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "x.pdf", size: 10 }) })).status === 401);

// URL do chính thuật toán ký tạo ra: hợp lệ thì được, hết hạn thì bị từ chối
const raw = (now, expires) => presignUrl({ method: "PUT", host: "localhost:54330", protocol: "http", path: "/papers-test/test/x.pdf", region: "auto", accessKeyId: "MOCKKEY123", secretAccessKey: "mock-secret/key+value", expires, now, signedHeaders: { "content-type": "application/pdf", "content-length": "10" } });
ok("URL ký đúng thì R2 giả lập chấp nhận (đối chứng)", (await upload(a, raw(new Date(), 60), "0123456789")) === 200);
ok("URL đã hết hạn bị từ chối", (await upload(a, raw(new Date(Date.now() - 10 * 60 * 1000), 60), "0123456789")) === 403);

// ---------- 5. Giới hạn 30 file mỗi người ----------
const many = Array.from({ length: 30 }, (_, k) => pub(k + 10, { fileId: `${me.id}/${k}-aaaaaa.pdf`, fileName: `f${k}.pdf` }));
r = await a.request.put(`${base}/api/profile`, { data: { ...cur, publications: many } });
ok("Lưu hồ sơ có 30 công bố đính kèm PDF", r.ok());
r = await sign(a, { name: "them.pdf", size: 1000, type: "application/pdf" });
ok("File thứ 31: bị từ chối (422) kèm hướng dẫn", r.status() === 422, (await r.json()).error?.slice(0, 60));
ok("Giảng viên khác vẫn tải được bình thường", (await sign(b, { name: "b.pdf", size: 1000, type: "application/pdf" })).ok());

// ---------- 6. Xoá file ----------
const keep = `${me.id}/${Date.now()}-del000.pdf`;
await fetch(`${r2}/__files`); // đảm bảo mock sống
const delInfo = await (await sign(b, { name: "d.pdf", size: 20, type: "application/pdf" })).json();
await upload(b, delInfo.uploadUrl, pdfBytes(20));
ok("Giảng viên khác không xoá được file của người khác (403)", (await a.request.delete(`${base}/api/files?path=${encodeURIComponent(delInfo.path)}`)).status() === 403);
ok("Chủ file xoá được file", (await b.request.delete(`${base}/api/files?path=${encodeURIComponent(delInfo.path)}`)).ok());
ok("File đã bị xoá khỏi R2", !(await files()).keys.includes(delInfo.path));
void keep;

await browser.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} đạt`);
process.exit(pass === results.length ? 0 : 1);
