// Chuyển các file PDF từ Supabase Storage (bucket "papers") sang Cloudflare R2, GIỮ NGUYÊN đường dẫn
// (nên các công bố đã đính kèm file không cần sửa gì). An toàn: không xoá gì ở Supabase, chạy lại được (bỏ qua file đã có đúng kích thước).
//
//   Chạy thử (không ghi gì):  node --env-file=.env.local scripts/migrate-storage-to-r2.mjs --dry-run
//   Chạy thật:                node --env-file=.env.local scripts/migrate-storage-to-r2.mjs
//
// Cần các biến: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (tuỳ chọn R2_ENDPOINT).
// Khoá chỉ đọc từ biến môi trường, không bao giờ in ra màn hình.
import { presignUrl } from "../src/lib/sigv4.ts";

const dry = process.argv.includes("--dry-run");
const need = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"];
const missing = need.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Thiếu biến môi trường: ${missing.join(", ")}`);
  process.exit(2);
}

const SB = process.env.SUPABASE_URL.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sbHeaders = { apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { Authorization: `Bearer ${KEY}` }), "Content-Type": "application/json" };
const endpoint = process.env.R2_ENDPOINT ? new URL(process.env.R2_ENDPOINT) : null;
const sign = (method, key, extra = {}) =>
  presignUrl({
    method,
    host: endpoint ? endpoint.host : `${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    protocol: endpoint ? endpoint.protocol.replace(":", "") : "https",
    path: `/${process.env.R2_BUCKET}/${key}`,
    region: "auto",
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    expires: 600,
    ...extra,
  });

/** Liệt kê mọi file trong bucket "papers" (cấu trúc <userId>/<tên>.pdf). */
async function listAll() {
  const list = async (prefix) => {
    const out = [];
    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${SB}/storage/v1/object/list/papers`, { method: "POST", headers: sbHeaders, body: JSON.stringify({ prefix, limit: 1000, offset }) });
      if (!r.ok) throw new Error(`Không liệt kê được kho Supabase (${r.status})`);
      const batch = await r.json();
      out.push(...batch);
      if (batch.length < 1000) return out;
    }
  };
  const files = [];
  for (const top of await list("")) {
    if (top.id) files.push({ path: top.name, size: top.metadata?.size ?? null }); // file ở gốc (hiếm)
    else for (const f of await list(top.name)) if (f.id) files.push({ path: `${top.name}/${f.name}`, size: f.metadata?.size ?? null });
  }
  return files;
}

const files = await listAll();
console.log(`Tìm thấy ${files.length} file trong Supabase Storage.${dry ? " (chạy thử: không ghi gì)" : ""}`);
let copied = 0;
let skipped = 0;
let failed = 0;
for (const f of files) {
  try {
    const head = await fetch(sign("HEAD", f.path), { method: "HEAD" });
    const have = head.ok ? Number(head.headers.get("content-length")) : -1;
    if (head.ok && (f.size == null || have === Number(f.size))) {
      console.log(`  bỏ qua  ${f.path} (đã có trên R2, ${have} byte)`);
      skipped++;
      continue;
    }
    if (dry) {
      console.log(`  sẽ chép ${f.path} (${f.size ?? "?"} byte)`);
      continue;
    }
    const dl = await fetch(`${SB}/storage/v1/object/authenticated/papers/${f.path.split("/").map(encodeURIComponent).join("/")}`, { headers: sbHeaders });
    if (!dl.ok) throw new Error(`tải từ Supabase thất bại (${dl.status})`);
    const buf = Buffer.from(await dl.arrayBuffer());
    const up = await fetch(sign("PUT", f.path, { signedHeaders: { "content-type": "application/pdf", "content-length": String(buf.length) } }), {
      method: "PUT",
      headers: { "Content-Type": "application/pdf" },
      body: buf,
    });
    if (!up.ok) throw new Error(`ghi lên R2 thất bại (${up.status})`);
    const check = await fetch(sign("HEAD", f.path), { method: "HEAD" });
    if (!check.ok || Number(check.headers.get("content-length")) !== buf.length) throw new Error("kiểm tra sau khi chép không khớp kích thước");
    console.log(`  đã chép ${f.path} (${buf.length} byte) và kiểm tra khớp`);
    copied++;
  } catch (e) {
    console.error(`  LỖI     ${f.path}: ${e.message}`);
    failed++;
  }
}
console.log(`\nXong: chép ${copied}, bỏ qua ${skipped}, lỗi ${failed}.`);
if (!dry && !failed) console.log("Supabase Storage chưa bị xoá gì. Khi đã kiểm tra web đọc được file từ R2, bạn có thể xoá file cũ ở Supabase để giải phóng dung lượng.");
process.exit(failed ? 1 : 0);
