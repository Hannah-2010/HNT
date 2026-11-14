// Kiểm tra kết nối Supabase và 3 bảng. Dùng: node scripts/check-supabase.mjs
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const url = env.SUPABASE_URL?.replace(/\/$/, "");
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.log("Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong .env.local");
  process.exit(1);
}
let bad = 0;
for (const t of ["users", "profiles", "notifications"]) {
  const r = await fetch(`${url}/rest/v1/${t}?select=id&limit=1`, {
    headers: key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` },
  });
  const body = r.ok ? "" : (await r.text()).slice(0, 160);
  console.log(`${r.ok ? "OK  " : "LỖI"} bảng ${t} (${r.status}) ${body}`);
  if (!r.ok) bad++;
}
console.log(bad ? "\nChưa sẵn sàng: chạy supabase/schema.sql và kiểm tra khoá service_role." : "\nSupabase sẵn sàng.");
process.exit(bad ? 1 : 0);
