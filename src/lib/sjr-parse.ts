/**
 * Đọc tệp CSV "Download data" của SCImago Journal Rank (dấu phân cách ";", số thập phân dùng dấu phẩy).
 * Chạy ở trình duyệt để không bị giới hạn kích thước request. Chịu được thứ tự cột khác nhau giữa các năm.
 */
export type Q = "Q1" | "Q2" | "Q3" | "Q4";
export interface ParsedJournal {
  title: string;
  issn: string[];
  sjr: number;
  best: Q | "";
  categories: { name: string; q: Q }[];
  areas: string[];
}

export const normIssn = (s: string) => s.replace(/[^0-9Xx]/g, "").toUpperCase();
export const normTitle = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Khoá hàng chính của một tạp chí: ISSN đầu tiên, nếu không có ISSN thì theo tên chuẩn hoá ("t:<tên>").
 * Mỗi tạp chí chỉ MỘT hàng (trước đây mỗi ISSN và mỗi tên một hàng chứa lặp lại toàn bộ dữ liệu → tốn gấp ~2,7 lần).
 */
export function journalKey(year: number, issn: string[], title: string): string {
  if (issn[0]) return `${year}:${issn[0]}`;
  const t = normTitle(title);
  return t ? `${year}:t:${t}` : "";
}

/**
 * Biến danh sách tạp chí đã đọc thành các hàng chỉ mục: MỘT hàng mỗi tạp chí, khoá = `journalKey`.
 * Thêm hai trường để tra bằng chỉ mục: `t` (tên chuẩn hoá) và `i2` (ISSN thứ hai, nếu có).
 */
export function toIndexRows(year: number, journals: ParsedJournal[]) {
  const rows: Record<string, unknown> = {};
  for (const j of journals) {
    const key = journalKey(year, j.issn, j.title);
    if (!key) continue;
    const t = normTitle(j.title);
    rows[key] = {
      title: j.title,
      issn: j.issn,
      year,
      sjr: j.sjr,
      best: j.best,
      categories: j.categories,
      areas: j.areas,
      ...(t ? { t } : {}),
      ...(j.issn[1] ? { i2: j.issn[1] } : {}),
    };
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------------------
// Kho SJR trên Cloudflare R2: mỗi năm chia thành SHARD_COUNT tệp JSON nhỏ. Tệp = { khoá tra cứu → tạp chí }.
// Khoá tra cứu: "i:<ISSN>" (mọi ISSN của tạp chí) và "t:<tên chuẩn hoá>". Tệp của một khoá được chọn bằng băm FNV-1a.
// Trình duyệt dựng sẵn toàn bộ tệp rồi tải thẳng lên R2; máy chủ chỉ đọc đúng MỘT tệp nhỏ (~40KB) cho mỗi lần tra.
// ---------------------------------------------------------------------------------------------------------
export const SHARD_COUNT = 1024;

/** Băm FNV-1a 32 bit (thuần tuý, đồng nhất giữa trình duyệt và máy chủ). */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Tên tệp (3 chữ số hex + ".json") chứa khoá tra cứu `key`. */
export const shardName = (key: string) => `${(fnv1a(key) % SHARD_COUNT).toString(16).padStart(3, "0")}.json`;
export const validShardName = (n: string) => /^[0-9a-f]{3}\.json$/.test(n) && parseInt(n.slice(0, 3), 16) < SHARD_COUNT;

export const issnKey = (issn: string) => `i:${normIssn(issn)}`;
export const titleKey = (title: string) => `t:${normTitle(title)}`;

/** Tách mọi ISSN trong chuỗi người dùng nhập (vd. "1234-5678 (print), 8765-4321", "ISSN: 12345678"). */
export function extractIssns(input: string): string[] {
  const found = [...input.matchAll(/(?<![0-9A-Za-z])(\d{4})[-\s]?(\d{3}[\dXx])(?![0-9A-Za-z])/g)].map((m) => (m[1] + m[2]).toUpperCase());
  const out = [...new Set(found)];
  if (!out.length) {
    const flat = normIssn(input);
    if (flat.length === 8) out.push(flat);
  }
  return out;
}

/** Kiểm tra chữ số kiểm tra của ISSN (mod 11) — phát hiện ISSN gõ sai. */
export function issnValid(issn: string): boolean {
  const s = normIssn(issn);
  if (!/^\d{7}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += Number(s[i]) * (8 - i);
  const check = (11 - (sum % 11)) % 11;
  return (check === 10 ? "X" : String(check)) === s[7];
}

/**
 * Các dạng tên tương đương của một tạp chí, CHÍNH XÁC NHẤT TRƯỚC: tên chuẩn hoá; bỏ phần trong ngoặc ("(Print)", "(London)");
 * bỏ mạo từ "the" ở đầu; bỏ cả hai. Dùng cho cả dựng chỉ mục lẫn tra cứu.
 */
export function titleVariants(title: string): string[] {
  const stripBrackets = (t: string) => t.replace(/\s*[(\[][^)\]]*[)\]]\s*/g, " ");
  const noThe = (t: string) => t.replace(/^the /, "");
  const v0 = normTitle(title);
  const v1 = normTitle(stripBrackets(title));
  return [...new Set([v0, noThe(v0), v1, noThe(v1)])].filter((t) => t.length >= 3);
}

/** Dựng toàn bộ các tệp của một năm: tên tệp → nội dung JSON (đủ SHARD_COUNT tệp, tệp trống là "{}"). */
export function buildShards(year: number, journals: ParsedJournal[]): Record<string, string> {
  const shards: Record<string, Record<string, unknown>> = {};
  for (let i = 0; i < SHARD_COUNT; i++) shards[`${i.toString(16).padStart(3, "0")}.json`] = {};
  const put = (k: string, rec: unknown) => {
    const shard = shards[shardName(k)];
    if (!(k in shard)) shard[k] = rec; // trùng khoá: giữ tạp chí xuất hiện trước (xếp hạng cao hơn trong tệp SCImago)
  };
  const recs = journals.map((j) => ({ title: j.title, issn: j.issn, year, sjr: j.sjr, best: j.best, categories: j.categories, areas: j.areas }));
  // Lượt 1: khoá chính (mọi ISSN + tên chuẩn hoá đầy đủ) — luôn thắng khoá phụ
  recs.forEach((rec, i) => {
    for (const s of journals[i].issn) put(issnKey(s), rec);
    const t = normTitle(journals[i].title);
    if (t) put(`t:${t}`, rec);
  });
  // Lượt 2: khoá phụ (tên bỏ ngoặc / bỏ "the"). Khoá phụ mà từ 2 tạp chí trở lên cùng muốn thì BỎ (tra nhầm còn hại hơn không tra được).
  const claim = new Map<string, number>();
  const alias = (i: number) => titleVariants(journals[i].title).slice(1).map((v) => `t:${v}`);
  for (let i = 0; i < recs.length; i++) for (const k of new Set(alias(i))) claim.set(k, (claim.get(k) ?? 0) + 1);
  for (let i = 0; i < recs.length; i++) for (const k of new Set(alias(i))) if (claim.get(k) === 1) put(k, recs[i]);
  return Object.fromEntries(Object.entries(shards).map(([n, v]) => [n, JSON.stringify(v)]));
}

export function parseCsv(text: string): string[][] {
  const delim = (text.slice(0, 2000).match(/;/g)?.length ?? 0) >= (text.slice(0, 2000).match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQ = false;
      } else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Năm của tệp CSV SCImago: lấy từ tiêu đề cột "Total Docs. (2024)" (không có thì 0). */
export function detectYear(csv: string): number {
  const head = csv.slice(0, 4000).split(/\r?\n/, 1)[0] ?? "";
  const m = head.match(/\(((?:19|20)\d{2})\)/);
  return m ? Number(m[1]) : 0;
}

/** Năm đoán từ tên tệp (vd. "scimagojr 2023.csv") — lấy số 4 chữ số cuối cùng trong khoảng 2000–năm sau. */
export function yearFromName(name: string, maxYear: number): number {
  const all = [...name.matchAll(/(?<!\d)(20\d{2})(?!\d)/g)].map((m) => Number(m[1])).filter((y) => y <= maxYear);
  return all.length ? all[all.length - 1] : 0;
}

const isQ = (s: string): s is Q => /^Q[1-4]$/.test(s);

export function parseSjr(csv: string): { journals: ParsedJournal[]; error?: string } {
  const text = csv.replace(/^﻿/, "");
  const rows = parseCsv(text);
  if (rows.length < 2) return { journals: [], error: "Tệp trống hoặc không đúng định dạng." };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
  const iTitle = col("title");
  const iIssn = col("issn");
  const iSjr = col("sjr best quartile") >= 0 ? head.findIndex((h) => h === "sjr") : col("sjr");
  const iBest = col("sjr best quartile", "best quartile");
  const iCat = col("categories");
  const iAreas = col("areas");
  if (iTitle < 0 || iIssn < 0) {
    return { journals: [], error: "Không tìm thấy cột Title/Issn. Hãy dùng tệp CSV tải từ scimagojr.com (Journal Rankings → Download data)." };
  }

  const journals: ParsedJournal[] = [];
  for (const r of rows.slice(1)) {
    const title = (r[iTitle] ?? "").trim();
    if (!title) continue;
    const issn = (r[iIssn] ?? "")
      .split(/[,;\s]+/)
      .map((s) => s.replace(/[^0-9Xx]/g, "").toUpperCase())
      .filter((s) => s.length === 8);
    const categories: ParsedJournal["categories"] = [];
    for (const part of (iCat >= 0 ? r[iCat] ?? "" : "").split(";")) {
      const m = part.trim().match(/^(.*?)\s*\((Q[1-4])\)$/);
      if (m && isQ(m[2])) categories.push({ name: m[1].trim(), q: m[2] });
    }
    let best: Q | "" = iBest >= 0 && isQ((r[iBest] ?? "").trim()) ? ((r[iBest] ?? "").trim() as Q) : "";
    // "Best quartile" = hạng cao nhất trong các chuyên ngành của tạp chí
    if (categories.length) best = categories.map((c) => c.q).sort()[0];
    const sjr = Number((iSjr >= 0 ? r[iSjr] ?? "" : "").replace(",", ".")) || 0;
    const areas = (iAreas >= 0 ? r[iAreas] ?? "" : "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    journals.push({ title, issn, sjr, best, categories, areas });
  }
  if (!journals.length) return { journals, error: "Không đọc được dòng dữ liệu nào." };
  return { journals };
}
