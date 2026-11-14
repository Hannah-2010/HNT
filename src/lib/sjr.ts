import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { normIssn, normTitle, issnKey, shardName, extractIssns, issnValid, titleVariants } from "./sjr-parse";
import { r2Configured, r2Get, r2Put } from "./r2";

/**
 * Chỉ mục SCImago Journal Rank (SJR) để xác định Q1–Q4 của tạp chí.
 *
 * Nguồn: tệp CSV "Download data" của https://www.scimagojr.com/journalrank.php (admin tải về và nạp vào hệ thống,
 * vì SCImago chặn truy cập tự động). Mỗi hàng chỉ mục:
 *   MỘT hàng mỗi tạp chí: id = "<năm>:<ISSN đầu tiên>" (không có ISSN: "<năm>:t:<tên chuẩn hoá>")
 *   data = { title, issn[], year, sjr, best, categories:[{name,q}], areas:[…], t (tên chuẩn hoá), i2 (ISSN thứ hai) }
 *   Tra: khoá chính theo ISSN đầu/tên → nếu không thấy thì tra theo `i2` / `t` (có chỉ mục). Dữ liệu cũ (mỗi ISSN và mỗi tên một hàng)
 *   vẫn tra được và có thể nén bằng `compactYear`.
 * Lưu ở bảng Supabase `sjr_journals` (tra cứu theo khoá chính, KHÔNG nạp vào bộ nhớ như dữ liệu hồ sơ) hoặc
 * thư mục data/sjr (chạy cục bộ).
 */
export interface SjrJournal {
  title: string;
  issn: string[];
  year: number;
  sjr: number;
  best: "Q1" | "Q2" | "Q3" | "Q4" | "";
  categories: { name: string; q: "Q1" | "Q2" | "Q3" | "Q4" }[];
  areas: string[];
  /** Tên chuẩn hoá (để tra bằng chỉ mục theo tên). Có từ khi dùng bố cục một-hàng-mỗi-tạp-chí. */
  t?: string;
  /** ISSN thứ hai (để tra bằng chỉ mục). */
  i2?: string;
}

export { normIssn, normTitle };

/** "r2": dữ liệu nằm ở Cloudflare R2 (tệp JSON chia nhỏ); "db": bảng Supabase `sjr_journals` hoặc file cục bộ (bố cục cũ). */
export const sjrDriver = (): "r2" | "db" => (r2Configured() ? "r2" : "db");

const remote = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const base = () => process.env.SUPABASE_URL!.replace(/\/$/, "");
const hdr = () => {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return { apikey: k, ...(k.startsWith("sb_") ? {} : { Authorization: `Bearer ${k}` }), "Content-Type": "application/json" };
};

// ---- Cục bộ: data/sjr/<năm>.json ----
const DIR = path.join(process.cwd(), "data", "sjr");
const mem = new Map<number, Record<string, SjrJournal>>();

async function loadLocal(year: number) {
  const hit = mem.get(year);
  if (hit) return hit;
  try {
    const j = JSON.parse(await fs.readFile(path.join(DIR, `${year}.json`), "utf8")) as Record<string, SjrJournal>;
    mem.set(year, j);
    return j;
  } catch {
    return {};
  }
}

/** Ghi một lô hàng chỉ mục (id → journal). */
export async function putBatch(year: number, rows: Record<string, SjrJournal>) {
  if (remote()) {
    const entries = Object.entries(rows).map(([id, data]) => ({ id, data }));
    for (let i = 0; i < entries.length; i += 500) {
      const r = await fetch(`${base()}/rest/v1/sjr_journals?on_conflict=id`, {
        method: "POST",
        headers: { ...hdr(), Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(entries.slice(i, i + 500)),
      });
      if (!r.ok) throw new Error(`Không ghi được dữ liệu SJR (${r.status}). Đã chạy supabase/schema.sql mới chưa?`);
    }
    return;
  }
  const cur = await loadLocal(year);
  Object.assign(cur, rows);
  mem.set(year, cur);
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(path.join(DIR, `${year}.json`), JSON.stringify(cur), "utf8");
}

async function getIds(ids: string[]): Promise<Record<string, SjrJournal>> {
  if (!ids.length) return {};
  if (remote()) {
    const q = ids.map((i) => `"${i.replace(/"/g, "")}"`).join(",");
    const r = await fetch(`${base()}/rest/v1/sjr_journals?select=id,data&id=in.(${encodeURIComponent(q)})`, { headers: hdr(), cache: "no-store" });
    if (!r.ok) return {};
    const rows = (await r.json()) as { id: string; data: SjrJournal }[];
    return Object.fromEntries(rows.map((x) => [x.id, x.data]));
  }
  const out: Record<string, SjrJournal> = {};
  for (const id of ids) {
    const year = Number(id.split(":")[0]);
    const j = (await loadLocal(year))[id];
    if (j) out[id] = j;
  }
  return out;
}

/** Tìm một tạp chí của năm `year` có trường `field` (`i2` hoặc `t`) bằng `value`. */
async function findByField(year: number, field: "i2" | "t", value: string): Promise<SjrJournal | null> {
  if (remote()) {
    const r = await fetch(
      `${base()}/rest/v1/sjr_journals?select=id,data&id=like.${year}:*&data->>${field}=eq.${encodeURIComponent(value)}&limit=1`,
      { headers: hdr(), cache: "no-store" },
    );
    if (!r.ok) return null;
    const rows = (await r.json()) as { id: string; data: SjrJournal }[];
    return rows[0]?.data ?? null;
  }
  return Object.values(await loadLocal(year)).find((j) => j[field] === value) ?? null;
}

async function deleteIds(ids: string[]) {
  for (let i = 0; i < ids.length; i += 80) {
    const q = ids.slice(i, i + 80).map((x) => `"${x.replace(/"/g, "")}"`).join(",");
    const r = await fetch(`${base()}/rest/v1/sjr_journals?id=in.(${encodeURIComponent(q)})`, {
      method: "DELETE",
      headers: { ...hdr(), Prefer: "return=minimal" },
    });
    if (!r.ok) throw new Error(`Không xoá được dữ liệu SJR cũ (${r.status}).`);
  }
}

export interface CompactResult {
  scanned: number;
  /** Số hàng thừa đã xoá (hàng theo ISSN thứ hai / theo tên của tạp chí đã có hàng chính). */
  removed: number;
  /** Số hàng chính đã bổ sung trường `t`/`i2`. */
  updated: number;
  /** Con trỏ để gọi tiếp (null = đã xong năm này). */
  next: string | null;
}

/**
 * Nén dữ liệu SJR của một năm từ bố cục cũ (mỗi ISSN và mỗi tên một hàng) sang bố cục mới (một hàng mỗi tạp chí).
 * Chạy theo từng trang (con trỏ `after` = id cuối của trang trước) và có thể chạy lại nhiều lần (idempotent).
 * AN TOÀN DỮ LIỆU: một hàng chỉ bị xoá khi hàng chính cùng tạp chí (khoá = ISSN đầu tiên) tồn tại và trùng tên; nếu không (vd. hai tạp chí dùng
 * chung ISSN trong dữ liệu cũ) thì GIỮ LẠI, không mất tạp chí nào. Chỉ chạy trên Supabase (file cục bộ nhỏ, không cần nén).
 */
export async function compactYear(year: number, after = "", limit = 1500): Promise<CompactResult> {
  if (!remote()) return { scanned: 0, removed: 0, updated: 0, next: null };
  const afterQ = after ? `&id=gt.${encodeURIComponent(after)}` : "";
  const res = await fetch(`${base()}/rest/v1/sjr_journals?select=id,data&id=like.${year}:*${afterQ}&order=id&limit=${limit}`, {
    headers: hdr(),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Không đọc được dữ liệu SJR (${res.status}).`);
  const rows = (await res.json()) as { id: string; data: SjrJournal }[];

  // Hàng "thừa" ứng viên: tạp chí có ISSN nhưng hàng này không phải hàng khoá theo ISSN đầu tiên
  const cand = rows.filter((r) => r.data.issn?.length && r.id !== `${year}:${r.data.issn[0]}`);
  // Tra các hàng chính theo lô nhỏ (80 khoá/lần): một đường dẫn chứa cả nghìn khoá sẽ vượt giới hạn độ dài URL
  const primaryIds = [...new Set(cand.map((r) => `${year}:${r.data.issn[0]}`))];
  const primaries: Record<string, SjrJournal> = {};
  for (let i = 0; i < primaryIds.length; i += 80) Object.assign(primaries, await getIds(primaryIds.slice(i, i + 80)));
  const removable = new Set(
    cand
      .filter((r) => {
        const p = primaries[`${year}:${r.data.issn[0]}`];
        return p && normTitle(p.title) === normTitle(r.data.title);
      })
      .map((r) => r.id),
  );

  const updates: Record<string, SjrJournal> = {};
  for (const r of rows) {
    if (removable.has(r.id)) continue;
    const t = normTitle(r.data.title);
    const i2 = r.data.issn?.[1];
    if ((t && r.data.t !== t) || (i2 && r.data.i2 !== i2)) updates[r.id] = { ...r.data, ...(t ? { t } : {}), ...(i2 ? { i2 } : {}) };
  }
  if (Object.keys(updates).length) await putBatch(year, updates);
  if (removable.size) await deleteIds([...removable]);
  return {
    scanned: rows.length,
    removed: removable.size,
    updated: Object.keys(updates).length,
    next: rows.length === limit ? rows[rows.length - 1].id : null,
  };
}

// ---- Cloudflare R2: sjr/manifest.json + sjr/<năm>/<3 hex>.json ----
export const MANIFEST_KEY = "sjr/manifest.json";
export const shardKey = (year: number, name: string) => `sjr/${year}/${name}`;
interface Manifest {
  years: Record<string, { count: number; updatedAt: string }>;
}
const TTL = 5 * 60 * 1000;
let manifestCache: { at: number; data: Manifest } | null = null;
type Shard = Record<string, SjrJournal>;
const shardCache = new Map<string, { at: number; data: Promise<Shard> }>();

async function readManifest(fresh = false): Promise<Manifest> {
  if (!fresh && manifestCache && Date.now() - manifestCache.at < 60_000) return manifestCache.data;
  let data: Manifest = { years: {} }; // R2 trả 404 = chưa nạp năm nào
  try {
    const t = await r2Get(MANIFEST_KEY);
    if (t) data = JSON.parse(t) as Manifest;
  } catch (e) {
    // Lỗi tạm thời của R2: KHÔNG coi là "chưa có dữ liệu". Dùng bản đã nhớ (thử lại sau 10 giây); chưa có bản nào thì báo lỗi.
    if (manifestCache) {
      manifestCache = { at: Date.now() - 50_000, data: manifestCache.data };
      return manifestCache.data;
    }
    throw e;
  }
  manifestCache = { at: Date.now(), data };
  return data;
}

/** Ghi nhận năm đã nạp xong (gọi sau khi trình duyệt tải đủ các tệp lên R2). */
export async function recordYear(year: number, count: number) {
  const m = await readManifest(true);
  m.years[String(year)] = { count, updatedAt: new Date().toISOString() };
  await r2Put(MANIFEST_KEY, JSON.stringify(m));
  manifestCache = { at: Date.now(), data: m };
  for (const k of [...shardCache.keys()]) if (k.startsWith(`${year}/`)) shardCache.delete(k);
}

/** Đọc một tệp chỉ mục (nhớ 5 phút; nhiều yêu cầu cùng lúc dùng chung MỘT lần đọc R2). */
function r2Shard(year: number, name: string): Promise<Shard> {
  const ck = `${year}/${name}`;
  const hit = shardCache.get(ck);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const data = (async () => {
    const t = await r2Get(shardKey(year, name));
    return t ? (JSON.parse(t) as Shard) : {};
  })();
  if (shardCache.size >= 300) shardCache.delete(shardCache.keys().next().value as string);
  shardCache.set(ck, { at: Date.now(), data });
  // Lỗi tạm thời thì không nhớ kết quả hỏng: lần sau đọc lại
  data.catch(() => {
    if (shardCache.get(ck)?.data === data) shardCache.delete(ck);
  });
  return data;
}

/** Tra trong một năm: ISSN (mọi ISSN người dùng nhập) ưu tiên hơn tên; tên thử từ dạng chính xác nhất. Đọc các tệp cần thiết SONG SONG. */
async function findR2(year: number, issns: string[], titles: string[]): Promise<{ journal: SjrJournal; by: "issn" | "title" } | null> {
  const ik = issns.map(issnKey);
  const get = async (keys: string[]) => {
    const shards = await Promise.all(keys.map((k) => r2Shard(year, shardName(k))));
    return keys.map((k, i) => shards[i][k] ?? null);
  };
  // Vòng 1: mọi ISSN + tên chính xác nhất — cùng lúc
  const first = await get([...ik, ...titles.slice(0, 1).map((t) => `t:${t}`)]);
  const byIssn = first.slice(0, ik.length).find(Boolean);
  if (byIssn) return { journal: byIssn, by: "issn" };
  const byTitle = first[ik.length];
  if (byTitle) return { journal: byTitle, by: "title" };
  // Vòng 2 (chỉ khi chưa thấy): các dạng tên tương đương (bỏ ngoặc, bỏ "the")
  if (titles.length > 1) {
    const rest = await get(titles.slice(1).map((t) => `t:${t}`));
    const hit = rest.find(Boolean);
    if (hit) return { journal: hit, by: "title" };
  }
  return null;
}

/** Các năm đã nạp dữ liệu (mới nhất trước). */
export async function loadedYears(): Promise<number[]> {
  if (sjrDriver() === "r2") {
    return Object.keys((await readManifest()).years).map(Number).filter(Boolean).sort((a, b) => b - a);
  }
  if (remote()) {
    // Lấy mẫu theo từng năm gần đây: kiểm tra có ít nhất một hàng.
    const now = new Date().getFullYear();
    const years: number[] = [];
    for (let y = now; y >= now - 8; y--) {
      const r = await fetch(`${base()}/rest/v1/sjr_journals?select=id&id=like.${y}:*&limit=1`, { headers: hdr(), cache: "no-store" });
      if (r.ok && ((await r.json()) as unknown[]).length) years.push(y);
    }
    return years;
  }
  try {
    const f = await fs.readdir(DIR);
    return f.map((n) => Number(n.replace(".json", ""))).filter(Boolean).sort((a, b) => b - a);
  } catch {
    return [];
  }
}

export async function countYear(year: number): Promise<number> {
  if (sjrDriver() === "r2") return (await readManifest()).years[String(year)]?.count ?? 0;
  if (remote()) {
    const r = await fetch(`${base()}/rest/v1/sjr_journals?select=id&id=like.${year}:*&limit=1`, {
      headers: { ...hdr(), Prefer: "count=exact", Range: "0-0" },
      cache: "no-store",
    });
    const range = r.headers.get("content-range") ?? "";
    return Number(range.split("/")[1]) || 0;
  }
  return Object.keys(await loadLocal(year)).length;
}

export interface LookupResult {
  years: number[];
  journal: SjrJournal | null;
  usedYear: number;
  /** Tạp chí được tìm thấy nhờ ISSN hay nhờ tên. */
  matchedBy: "issn" | "title" | null;
  /** ISSN đã nhập có đúng chữ số kiểm tra không (undefined nếu không nhập ISSN) — để báo "gõ sai ISSN". */
  issnValid?: boolean;
}

/** Thứ tự năm cần thử: năm công bố trước, rồi năm gần nhất (cùng khoảng cách thì năm cũ hơn); không có năm công bố thì mới nhất trước. */
export function orderYears(years: number[], want?: number): number[] {
  if (!want) return [...years].sort((a, b) => b - a);
  return [...years].sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b);
}

/**
 * Tra cứu tạp chí theo ISSN (ưu tiên) hoặc tên. Dùng dữ liệu của năm công bố nếu đã nạp,
 * nếu không dùng năm gần nhất đã nạp.
 */
export async function lookup(opts: { issn?: string; title?: string; year?: number }): Promise<LookupResult> {
  const years = await loadedYears();
  const issns = opts.issn ? extractIssns(opts.issn) : [];
  const issnOk = opts.issn?.trim() ? issns.some(issnValid) : undefined;
  if (!years.length) return { years, journal: null, usedYear: 0, matchedBy: null, issnValid: issnOk };
  const order = orderYears(years, opts.year);
  const titles = opts.title ? titleVariants(opts.title) : [];

  if (sjrDriver() === "r2") {
    // Năm ưu tiên trước; chỉ khi không thấy mới thử đồng thời các năm còn lại (tối đa 5) rồi lấy năm gần nhất có kết quả
    const one = await findR2(order[0], issns, titles);
    if (one) return { years, journal: one.journal, usedYear: order[0], matchedBy: one.by, issnValid: issnOk };
    const rest = order.slice(1, 6);
    const hits = await Promise.all(rest.map((y) => findR2(y, issns, titles)));
    const i = hits.findIndex(Boolean);
    if (i >= 0) return { years, journal: hits[i]!.journal, usedYear: rest[i], matchedBy: hits[i]!.by, issnValid: issnOk };
    return { years, journal: null, usedYear: order[0], matchedBy: null, issnValid: issnOk };
  }

  // Bố cục cũ (Supabase / file cục bộ)
  const issn = issns[0] ?? "";
  const title = titles[0] ?? "";
  for (const y of order) {
    const ids = [issn.length >= 7 ? `${y}:${issn}` : "", title ? `${y}:t:${title}` : ""].filter(Boolean);
    const got = await getIds(ids);
    let hit = (issn && got[`${y}:${issn}`]) || (title && got[`${y}:t:${title}`]) || null;
    let by: "issn" | "title" = issn && got[`${y}:${issn}`] ? "issn" : "title";
    // Không trùng khoá chính: tra theo ISSN thứ hai, rồi theo tên chuẩn hoá (cả hai đều có chỉ mục)
    if (!hit && issn.length >= 7) {
      hit = await findByField(y, "i2", issn);
      by = "issn";
    }
    if (!hit && title) {
      hit = await findByField(y, "t", title);
      by = "title";
    }
    if (hit) return { years, journal: hit, usedYear: y, matchedBy: by, issnValid: issnOk };
  }
  return { years, journal: null, usedYear: order[0], matchedBy: null, issnValid: issnOk };
}
