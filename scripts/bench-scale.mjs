// Đo số dòng cơ sở dữ liệu mà mỗi loại request đọc, trên dữ liệu lớn giả lập (cần mock Supabase sạch + app đang chạy).
// Dùng: node scripts/bench-scale.mjs [số giảng viên = 2000]
// Kết quả so với cách cũ (mỗi request đọc TOÀN BỘ users + profiles + notifications).
import { chromium } from "playwright";

const base = "http://localhost:3000";
const mock = "http://localhost:54321";
const N = Number(process.argv[2] ?? 2000);
const KEY = "mock-service-role-key";

const post = (table, rows) =>
  fetch(`${mock}/rest/v1/${table}`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(rows) });
const stats = async () => (await fetch(`${mock}/__stats`)).json();
const reset = () => fetch(`${mock}/__reset`);

// ---- nạp dữ liệu giả: 80% trường HCMUTE, 20% trường mẫu; mỗi hồ sơ ~12 KB (30 công bố)
const faculties = ["Khoa Công nghệ Thông tin", "Khoa Cơ khí Chế tạo máy", "Khoa Điện – Điện tử", "Khoa Kinh tế"];
const users = [];
const profiles = [];
const notifs = [];
for (let i = 0; i < N; i++) {
  const id = `u${String(i).padStart(5, "0")}`;
  const school = i % 5 === 0 ? "demo" : "hcmute";
  const email = `gv${i}@${school === "demo" ? "demo-university.edu.vn" : "hcmute.edu.vn"}`;
  users.push({ id, data: { id, email, name: `Giảng viên ${i}`, role: "user", status: "approved", schoolId: school, createdAt: new Date().toISOString() } });
  const pubs = Array.from({ length: 30 }, (_, k) => ({ id: `p${k}`, kind: "journal", form: "Tạp chí trong nước", title: `Bài báo số ${k} của giảng viên ${i} về học máy và ứng dụng`, authors: "A, B, C", venue: "Tạp chí Khoa học", issn: "1859-0001", doi: "", year: "2025", month: "3", note: "", verify: "", verifyUrl: "" }));
  profiles.push({ id, data: { basic: { fullName: `Giảng viên ${i}`, gender: "Nam", faculty: faculties[i % 4], department: `Bộ môn ${i % 10}`, workUnit: "x", email, birthDate: "1985-05-05", citizenId: "012345678901", phoneMobile: "0912345678", address: "x" }, degrees: [], languages: [], work: [], projects: [], publications: pubs, awards: [], subjects: [], extra: { visiting: false, research: false, consulting: false, researchDirections: [], visitingFields: [] }, online: { bio: "", others: [] }, updatedAt: new Date().toISOString() } });
  notifs.push({ id: `n${i}`, data: { id: `n${i}`, userId: id, title: "Chào mừng", body: "x", createdAt: new Date().toISOString(), read: false } });
}
for (let i = 0; i < N; i += 500) {
  await post("users", users.slice(i, i + 500));
  await post("profiles", profiles.slice(i, i + 500));
  await post("notifications", notifs.slice(i, i + 500));
}
console.log(`Đã nạp ${N} giảng viên (${Math.round((JSON.stringify(profiles).length / N) / 1024)} KB/hồ sơ).`);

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
const sum = (r) => Object.values(r).reduce((a, t) => a + t.rows, 0);
const calls = (r) => Object.values(r).reduce((a, t) => a + t.calls, 0);

async function measure(label, fn) {
  await reset();
  await fn();
  const { reads } = await stats();
  console.log(`${label.padEnd(58)} ${String(sum(reads)).padStart(7)} dòng / ${String(calls(reads)).padStart(3)} truy vấn`);
  return sum(reads);
}

// Giảng viên thật (tài khoản đã có trong dữ liệu nạp)
const lec = await login("gv1@hcmute.edu.vn", "Giảng viên 1");
const oldPerRequest = N * 3; // cách cũ: users + profiles + notifications đều đọc hết mỗi request
console.log(`\nCách cũ: mỗi request đọc ~${oldPerRequest} dòng (${N} người dùng + ${N} hồ sơ + ${N} thông báo).\n`);

await measure("Giảng viên: mở trang chủ", () => lec.goto(`${base}/`, { waitUntil: "networkidle" }));
await measure("Giảng viên: mở Hồ sơ khoa học", () => lec.goto(`${base}/ho-so`, { waitUntil: "networkidle" }));
await measure("Giảng viên: API hồ sơ (GET)", async () => lec.request.get(`${base}/api/profile`));
await measure("Giảng viên: API thông báo", async () => lec.request.get(`${base}/api/notifications`));

// Admin của trường (email trong ADMIN_EMAILS của .env.local)
const adm = await login("thaitrungnho270306@gmail.com", "Trung Admin");
await measure("Admin trường: danh sách người dùng (cả trường)", async () => adm.request.get(`${base}/api/admin/users`));
await measure("Admin trường: thống kê tổng quan", async () => adm.request.get(`${base}/api/admin/overview`));
await measure("Admin trường: mở một hồ sơ", async () => adm.request.get(`${base}/api/admin/profile?id=u00001`));

await browser.close();
