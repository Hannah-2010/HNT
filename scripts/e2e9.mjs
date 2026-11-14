// Kiểm thử công cụ chuyển PDF từ Supabase Storage sang R2 (scripts/migrate-storage-to-r2.mjs).
// Cần: mock Supabase SẠCH (:54321) và mock R2 SẠCH (:54330); KHÔNG cần chạy app. Dùng: node scripts/e2e9.mjs
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

const sb = "http://localhost:54321";
const r2 = "http://localhost:54330";
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(!!cond);
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
};
const pdf = (n, tag) => Buffer.from(("%PDF-1.4\n% " + tag + "\n").padEnd(n, "x"));
const seed = { "userA/1-aaaaaa.pdf": pdf(1500, "a"), "userA/2-bbbbbb.pdf": pdf(40000, "b"), "userB/3-cccccc.pdf": pdf(700, "c") };

for (const [path, buf] of Object.entries(seed)) {
  const r = await fetch(`${sb}/storage/v1/object/upload/sign/papers/${path}?token=x`, { method: "PUT", body: buf });
  if (!r.ok) throw new Error(`Không nạp được file mẫu ${path}: ${r.status}`);
}

const run = (...args) =>
  spawnSync(process.execPath, ["scripts/migrate-storage-to-r2.mjs", ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      SUPABASE_URL: sb,
      SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
      R2_ACCOUNT_ID: "test",
      R2_ACCESS_KEY_ID: "MOCKKEY123",
      R2_SECRET_ACCESS_KEY: "mock-secret/key+value",
      R2_BUCKET: "papers-test",
      R2_ENDPOINT: r2,
    },
  });
const files = async () => (await fetch(`${r2}/__files`)).json();
const get = async (key) => {
  // lấy lại nội dung qua URL ký do chính công cụ ký (dùng thư viện ký của dự án)
  const { presignUrl } = await import("../src/lib/sigv4.ts");
  const url = presignUrl({ method: "GET", host: "localhost:54330", protocol: "http", path: `/papers-test/${key}`, region: "auto", accessKeyId: "MOCKKEY123", secretAccessKey: "mock-secret/key+value", expires: 60 });
  return Buffer.from(await (await fetch(url)).arrayBuffer());
};
const sha = (b) => createHash("sha256").update(b).digest("hex");

// ---------- 1. Thiếu cấu hình ----------
const noEnv = spawnSync(process.execPath, ["scripts/migrate-storage-to-r2.mjs"], { encoding: "utf8", env: { PATH: process.env.PATH } });
ok("Thiếu biến môi trường: dừng ngay, báo tên biến (không in giá trị)", noEnv.status === 2 && /Thiếu biến môi trường: SUPABASE_URL/.test(noEnv.stderr));

// ---------- 2. Chạy thử ----------
let r = run("--dry-run");
ok("Chạy thử: liệt kê 3 file và KHÔNG ghi gì lên R2", r.status === 0 && /Tìm thấy 3 file/.test(r.stdout) && (await files()).keys.length === 0, r.stdout.split("\n").slice(0, 2).join(" | "));

// ---------- 3. Chạy thật ----------
r = run();
const after = await files();
ok("Chạy thật: chép đủ 3 file, đúng đường dẫn cũ", r.status === 0 && /chép 3, bỏ qua 0, lỗi 0/.test(r.stdout) && Object.keys(seed).every((k) => after.keys.includes(k)), r.stdout.trim().split("\n").pop());
let same = true;
for (const [k, buf] of Object.entries(seed)) same &&= sha(await get(k)) === sha(buf);
ok("Nội dung trên R2 trùng khớp từng file (SHA-256)", same);
ok("Không in khoá bí mật ra màn hình", !r.stdout.includes("mock-secret") && !r.stdout.includes("mock-service-role-key") && !r.stderr.includes("mock-secret"));

// ---------- 4. Chạy lại ----------
r = run();
ok("Chạy lại: bỏ qua cả 3 file đã có (không chép trùng)", r.status === 0 && /chép 0, bỏ qua 3, lỗi 0/.test(r.stdout), r.stdout.trim().split("\n").pop());

// ---------- 5. File mới + file đổi kích thước ----------
await fetch(`${sb}/storage/v1/object/upload/sign/papers/userC/4-dddddd.pdf?token=x`, { method: "PUT", body: pdf(900, "d") });
await fetch(`${sb}/storage/v1/object/upload/sign/papers/userB/3-cccccc.pdf?token=x`, { method: "PUT", body: pdf(1200, "c2") }); // đổi kích thước
r = run();
ok("Chỉ chép file mới và file đã đổi (chép 2, bỏ qua 2)", r.status === 0 && /chép 2, bỏ qua 2, lỗi 0/.test(r.stdout), r.stdout.trim().split("\n").pop());
ok("Supabase không bị xoá gì", (await (await fetch(`${sb}/__stats`)).json()).files.length === 4);

console.log(`\n${results.filter(Boolean).length}/${results.length} đạt`);
process.exit(results.every(Boolean) ? 0 : 1);
