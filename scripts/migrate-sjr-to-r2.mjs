// Chuyển dữ liệu SJR từ bảng Supabase `sjr_journals` sang Cloudflare R2 (tệp JSON chia nhỏ theo năm).
// AN TOÀN: chỉ ĐỌC Supabase (không xoá gì), chạy lại được (ghi đè đúng các tệp của năm), có thể chỉ chuyển một năm.
//
//   Chạy thử:    node --env-file=.env.local scripts/migrate-sjr-to-r2.mjs --dry-run
//   Chạy thật:   node --env-file=.env.local scripts/migrate-sjr-to-r2.mjs [--year=2024]
//
// Cần: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (tuỳ chọn R2_ENDPOINT).
// Khoá chỉ đọc từ biến môi trường, không bao giờ in ra màn hình.
import { presignUrl } from "../src/lib/sigv4.ts";
import { buildShards, journalKey } from "../src/lib/sjr-parse.ts";

const dry = process.argv.includes("--dry-run");
const onlyYear = Number(process.argv.find((a) => a.startsWith("--year="))?.split("=")[1]) || 0;
const need = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"];
const missing = need.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Thiếu biến môi trường: ${missing.join(", ")}`);
  process.exit(2);
}

const SB = process.env.SUPABASE_URL.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sbHeaders = { apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { Authorization: `Bearer ${KEY}` }) };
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

/** fetch có thử lại (mạng đôi lúc ngắt giữa chừng khi tải nhiều dữ liệu). */
async function fetchRetry(url, init, tries = 5) {
  let last;
  for (let t = 0; t < tries; t++) {
    try {
      const r = await fetch(url, init);
      if (r.status < 500) return r;
      last = new Error(`HTTP ${r.status}`);
    } catch (e) {
      last = e;
    }
    await new Promise((res) => setTimeout(res, 1000 * (t + 1)));
  }
  throw last;
}

async function put(key, text) {
  const body = Buffer.from(text, "utf8");
  const url = sign("PUT", key, { signedHeaders: { "content-type": "application/json", "content-length": String(body.length) } });
  for (let t = 0; t < 3; t++) {
    const r = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body }).catch(() => null);
    if (r?.ok) return;
  }
  throw new Error(`Không ghi được ${key}`);
}

/** Đọc toàn bộ hàng của một năm bằng con trỏ khoá (id > cuối trang trước). */
async function readYear(year) {
  const rows = [];
  let after = "";
  for (;;) {
    const q = `${SB}/rest/v1/sjr_journals?select=id,data&id=like.${year}:*${after ? `&id=gt.${encodeURIComponent(after)}` : ""}&order=id&limit=500`;
    const r = await fetchRetry(q, { headers: sbHeaders });
    if (!r.ok) throw new Error(`Không đọc được Supabase (${r.status})`);
    const page = await r.json();
    rows.push(...page);
    if (page.length < 500) return rows;
    after = page[page.length - 1].id;
  }
}

const now = new Date().getFullYear();
const years = onlyYear ? [onlyYear] : Array.from({ length: 9 }, (_, i) => now - i);
const manifestUrl = sign("GET", "sjr/manifest.json");
const mr = await fetchRetry(manifestUrl);
const manifest = mr.ok ? await mr.json() : { years: {} };

for (const year of years) {
  const rows = await readYear(year);
  if (!rows.length) continue;
  // Bố cục cũ có nhiều hàng cho cùng một tạp chí: gom theo khoá hàng chính
  const byKey = new Map();
  for (const { data: d } of rows) {
    const k = journalKey(year, d.issn ?? [], d.title ?? "");
    if (k && !byKey.has(k)) byKey.set(k, { title: d.title, issn: d.issn ?? [], sjr: d.sjr ?? 0, best: d.best ?? "", categories: d.categories ?? [], areas: d.areas ?? [] });
  }
  const journals = [...byKey.values()];
  const shards = buildShards(year, journals);
  const bytes = Object.values(shards).reduce((a, s) => a + Buffer.byteLength(s), 0);
  console.log(`${year}: ${rows.length} hàng Supabase → ${journals.length} tạp chí → ${Object.keys(shards).length} tệp, ${(bytes / 1048576).toFixed(1)} MB`);
  if (dry) continue;
  const names = Object.keys(shards);
  let next = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < names.length) {
        const n = names[next++];
        await put(`sjr/${year}/${n}`, shards[n]);
      }
    }),
  );
  manifest.years[String(year)] = { count: journals.length, updatedAt: new Date().toISOString() };
  await put("sjr/manifest.json", JSON.stringify(manifest));
  console.log(`${year}: đã ghi lên R2 và cập nhật manifest.`);
}
console.log(dry ? "Chạy thử xong (chưa ghi gì)." : "Xong. Supabase chưa bị xoá gì.");
