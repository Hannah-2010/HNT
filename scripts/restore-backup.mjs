// Khôi phục dữ liệu từ một bản sao lưu (tệp llkh-du-lieu-*.json hoặc .json.enc đã tải về từ Google Drive).
//
//   Xem trước (KHÔNG ghi gì):  node --env-file=.env.local scripts/restore-backup.mjs <tệp>
//   Ghi thật:                  node --env-file=.env.local scripts/restore-backup.mjs <tệp> --apply
//   Tệp đã mã hoá:             thêm  --passphrase=<mật khẩu>   (hoặc đặt biến BACKUP_PASSPHRASE)
//
// Cần SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY của dự án ĐÍCH. Mặc định chỉ xem trước. Khi --apply, mỗi dòng được ghi theo id
// (dòng đã có thì bị GHI ĐÈ bằng bản sao lưu, dòng chỉ có ở đích thì GIỮ NGUYÊN — không xoá gì). Không in thông tin cá nhân ra màn hình.
import { readFileSync } from "node:fs";
import { decryptBackup, isEncryptedBackup } from "../src/lib/backup-crypto.ts";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const apply = args.includes("--apply");
const pass = args.find((a) => a.startsWith("--passphrase="))?.slice(13) ?? process.env.BACKUP_PASSPHRASE ?? "";
if (!file) {
  console.error("Cách dùng: node --env-file=.env.local scripts/restore-backup.mjs <tệp sao lưu> [--apply] [--passphrase=...]");
  process.exit(2);
}

let raw = readFileSync(file);
if (isEncryptedBackup(raw)) {
  if (!pass) {
    console.error("Tệp đã mã hoá: thêm --passphrase=<mật khẩu>.");
    process.exit(2);
  }
  raw = decryptBackup(raw, pass);
}
let b;
try {
  b = JSON.parse(raw.toString("utf8"));
} catch {
  console.error("Tệp không phải JSON hợp lệ (hỏng hoặc sai mật khẩu?).");
  process.exit(2);
}
if (b.format !== "llkh-backup/1") {
  console.error(`Định dạng không nhận ra: ${b.format ?? "(không có)"}`);
  process.exit(2);
}

const rows = {
  users: (b.users ?? []).map((u) => ({ id: u.id, data: u })),
  profiles: Object.entries(b.profiles ?? {}).map(([id, data]) => ({ id, data })),
  notifications: (b.notifications ?? []).map((n) => ({ id: n.id, data: n })),
  audit_logs: (b.audit ?? []).map((a) => ({ id: a.id, data: a })),
  school_settings: Object.entries(b.settings ?? {}).map(([id, data]) => ({ id, data })),
};
console.log(`Bản sao lưu lúc ${b.exportedAt}:`);
for (const [t, r] of Object.entries(rows)) console.log(`  ${t.padEnd(16)} ${r.length} dòng`);
if (!rows.users.length) {
  console.error("\nBản sao lưu KHÔNG có tài khoản nào — từ chối khôi phục (có thể là bản chụp lúc dữ liệu đã mất).");
  process.exit(3);
}
if (!apply) {
  console.log("\nChỉ xem trước. Thêm --apply để ghi vào Supabase của SUPABASE_URL hiện tại.");
  process.exit(0);
}

const SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SB || !KEY) {
  console.error("Thiếu SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(2);
}
const headers = { apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { Authorization: `Bearer ${KEY}` }), "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" };
console.log(`\nĐang ghi vào ${new URL(SB).host} ...`);
for (const [table, list] of Object.entries(rows)) {
  for (let i = 0; i < list.length; i += 500) {
    let ok = false;
    for (let t = 0; t < 3 && !ok; t++) {
      const r = await fetch(`${SB}/rest/v1/${table}?on_conflict=id`, { method: "POST", headers, body: JSON.stringify(list.slice(i, i + 500)) }).catch(() => null);
      ok = !!r?.ok;
      if (!ok && table === "audit_logs" && r && r.status === 404) ok = true; // bảng nhật ký có thể chưa tạo: bỏ qua
    }
    if (!ok) {
      console.error(`Lỗi khi ghi bảng ${table} (dòng ${i}). Dừng. Có thể chạy lại lệnh (ghi theo id nên an toàn khi chạy lại).`);
      process.exit(1);
    }
  }
  console.log(`  ${table.padEnd(16)} đã ghi ${list.length} dòng`);
}
console.log("\nXong. Kiểm tra bằng cách đăng nhập web và mở một hồ sơ.");
