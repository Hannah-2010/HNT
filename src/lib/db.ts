import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { AuditEntry, Notification, Profile, SchoolSettings, User } from "./types";
import { seedDemo } from "./seed";
import { uid, withDefaults } from "./rules";
import { DEFAULT_SCHOOL_ID, getSchool } from "./schools";

/**
 * Lớp lưu trữ duy nhất của ứng dụng.
 *  - Có SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY → dùng Supabase (PostgREST), xem supabase/schema.sql.
 *  - Không có → file JSON data/db.json (chỉ để chạy cục bộ; Vercel không giữ file).
 * Phần còn lại của app chỉ dùng readDb() / mutateDb() nên không phụ thuộc backend.
 */
export interface DB {
  users: User[];
  profiles: Record<string, Profile>;
  notifications: Notification[];
  /** Nhật ký thao tác của admin. */
  audit: AuditEntry[];
  /** Cấu hình riêng của từng trường (khoá = id trường). */
  settings: Record<string, SchoolSettings>;
}

/**
 * Phạm vi tải dữ liệu — chỉ đọc những dòng cần cho request, KHÔNG đọc cả bảng.
 * Không truyền gì (hoặc chỉ `audit`) = tải TOÀN BỘ: chậm khi dữ liệu lớn, chỉ dùng cho số liệu hệ thống.
 * Cấu hình trường (`settings`, rất nhỏ) luôn được tải kèm.
 */
export interface Scope {
  /** Một người dùng và hồ sơ của họ. */
  userId?: string;
  /** Nhiều người dùng theo id, kèm hồ sơ (vd. cập nhật hàng loạt cho đúng những người liên quan). */
  userIds?: string[];
  /** Một người dùng theo email (đã viết thường). */
  email?: string;
  /** Mọi người dùng của một trường và hồ sơ của họ (admin/quản lý). */
  schoolId?: string;
  /** Không tải người dùng/hồ sơ nào, chỉ cấu hình trường (vd. chỉ cần ghi nhật ký). */
  none?: boolean;
  /** Kèm thông báo của `userId`. */
  notifications?: boolean;
  /** Kèm các thông báo có id này (vd. kiểm tra đã gửi thông báo ghép cặp chưa). */
  notificationIds?: string[];
  /** Kèm nhật ký (cả bảng). */
  audit?: boolean;
}
// Chỉ "tải toàn bộ" khi KHÔNG có điều kiện nào. So sánh với undefined (không phải giá trị falsy) để chuỗi rỗng
// như userId: "" không bao giờ bị hiểu nhầm là "không giới hạn".
const isFull = (s: Scope) => s.userId === undefined && s.userIds === undefined && s.email === undefined && s.schoolId === undefined && !s.none;

const g = globalThis as unknown as { __dbQueue?: Promise<unknown> };
const empty = (): DB => ({ users: [], profiles: {}, notifications: [], audit: [], settings: {} });
const firstRun = (): DB => (process.env.SEED_DEMO === "1" ? seedDemo() : empty());

const supabaseUrl = () => process.env.SUPABASE_URL?.replace(/\/$/, "");
const hasSupabase = () => Boolean(supabaseUrl() && process.env.SUPABASE_SERVICE_ROLE_KEY);

// ---------------------------------------------------------------- file JSON
const FILE = path.join(process.cwd(), "data", "db.json");

async function loadFile(): Promise<DB> {
  try {
    const db = JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
    db.audit ??= [];
    db.settings ??= {};
    for (const id of Object.keys(db.profiles)) db.profiles[id] = withDefaults(db.profiles[id]);
    return db;
  } catch {
    const fresh = firstRun();
    await saveFile(fresh);
    return fresh;
  }
}

/** Bản đọc thu hẹp theo phạm vi (chỉ dùng cho backend file; Supabase thu hẹp ngay ở truy vấn). */
function narrow(db: DB, s: Scope): DB {
  if (isFull(s)) return s.audit ? db : { ...db, audit: [] };
  const sid = s.schoolId ? getSchool(s.schoolId).id : "";
  const users = db.users.filter((u) =>
    s.userId !== undefined ? u.id === s.userId : s.userIds ? s.userIds.includes(u.id) : s.email !== undefined ? u.email === s.email : s.schoolId !== undefined ? getSchool(u.schoolId).id === sid : false,
  );
  const ids = new Set(users.map((u) => u.id));
  return {
    users,
    profiles: Object.fromEntries(Object.entries(db.profiles).filter(([id]) => ids.has(id))),
    notifications: db.notifications.filter((n) => (s.notifications && s.userId ? n.userId === s.userId : false) || (s.notificationIds ?? []).includes(n.id)),
    audit: s.audit ? db.audit : [],
    settings: db.settings,
  };
}

async function saveFile(db: DB) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmp, FILE);
}

// ----------------------------------------------------------------- Supabase
type Table = "users" | "profiles" | "notifications" | "audit_logs" | "school_settings";
interface SbRow {
  id: string;
  data: unknown;
}

async function sb(pathAndQuery: string, init: RequestInit = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetch(`${supabaseUrl()}/rest/v1/${pathAndQuery}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      // Khoá mới dạng sb_secret_… không phải JWT nên chỉ gửi qua header apikey.
      ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

/** Đọc các dòng thoả `filter` (cú pháp PostgREST, vd. "id=eq.abc"), tự phân trang. */
async function selectRows(table: Table, filter = ""): Promise<SbRow[]> {
  const rows: SbRow[] = [];
  const page = 1000;
  for (let offset = 0; ; offset += page) {
    const res = await sb(`${table}?select=id,data${filter ? `&${filter}` : ""}&order=id&limit=${page}&offset=${offset}`);
    const batch = (await res.json()) as SbRow[];
    rows.push(...batch);
    if (batch.length < page) return rows;
  }
}
const selectAll = (table: Table) => selectRows(table);

const enc = encodeURIComponent;

/** Đọc theo danh sách id, cắt lô nhỏ để URL không quá dài và gửi song song vài lô một lúc. */
async function selectByIds(table: Table, ids: string[]): Promise<SbRow[]> {
  const per = 80;
  const groups: string[][] = [];
  for (let i = 0; i < ids.length; i += per) groups.push(ids.slice(i, i + per));
  const out: SbRow[] = [];
  for (let i = 0; i < groups.length; i += 6) {
    const parts = await Promise.all(
      groups.slice(i, i + 6).map((grp) => selectRows(table, `id=in.(${enc(grp.map((x) => `"${x.replace(/"/g, "")}"`).join(","))})`)),
    );
    for (const p of parts) out.push(...p);
  }
  return out;
}

/** Người dùng của một trường. Tài khoản cũ chưa gán trường thuộc trường mặc định. */
async function usersOfSchool(schoolId: string): Promise<SbRow[]> {
  const sid = getSchool(schoolId).id;
  const filters = [`data->>schoolId=eq.${enc(sid)}`];
  if (sid === DEFAULT_SCHOOL_ID) filters.push("data->>schoolId=is.null");
  const byId = new Map<string, SbRow>();
  for (const part of await Promise.all(filters.map((f) => selectRows("users", f)))) for (const r of part) byId.set(r.id, r);
  return [...byId.values()].filter((r) => getSchool((r.data as User).schoolId).id === sid);
}

async function upsert(table: Table, rows: SbRow[]) {
  for (let i = 0; i < rows.length; i += 500) {
    await sb(`${table}?on_conflict=id`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 500)),
    });
  }
}

/** Biểu diễn DB thành các dòng để so sánh/ghi theo từng bản ghi. */
function toRows(db: DB): Record<Table, Map<string, string>> {
  return {
    users: new Map(db.users.map((u) => [u.id, JSON.stringify(u)])),
    profiles: new Map(Object.entries(db.profiles).map(([id, p]) => [id, JSON.stringify(p)])),
    notifications: new Map(db.notifications.map((n) => [n.id, JSON.stringify(n)])),
    audit_logs: new Map((db.audit ?? []).map((a) => [a.id, JSON.stringify(a)])),
    school_settings: new Map(Object.entries(db.settings ?? {}).map(([id, s]) => [id, JSON.stringify(s)])),
  };
}

/** Bảng audit_logs có thể chưa được tạo (chưa chạy schema mới): bỏ qua lỗi để không làm hỏng ứng dụng. */
async function selectOptional(table: Table): Promise<SbRow[]> {
  try {
    return await selectAll(table);
  } catch {
    return [];
  }
}

async function selectRecentAudit(): Promise<SbRow[]> {
  try {
    return (await (await sb("audit_logs?select=id,data&order=data->>at.desc&limit=1000")).json()) as SbRow[];
  } catch {
    return []; // bảng chưa tạo
  }
}

/** Người dùng theo phạm vi (đã kiểm tra: phạm vi rỗng không bao giờ rơi vào nhánh "đọc hết"). */
async function selectUsers(scope: Scope): Promise<SbRow[]> {
  if (scope.userId !== undefined) return selectRows("users", `id=eq.${enc(scope.userId)}`);
  if (scope.userIds) return scope.userIds.length ? selectByIds("users", scope.userIds) : [];
  if (scope.email !== undefined) return selectRows("users", `data->>email=eq.${enc(scope.email)}`);
  if (scope.schoolId !== undefined) return usersOfSchool(scope.schoolId);
  return []; // chỉ cấu hình trường
}

async function loadSb(scope: Scope): Promise<DB> {
  const full = isFull(scope);
  // Bảng cấu hình trường: chưa chạy schema thì coi như chưa có cấu hình riêng
  const settingsP = selectOptional("school_settings");
  // Nhật ký chỉ tăng theo thời gian: khi đã thu hẹp phạm vi chỉ đọc 1000 dòng MỚI NHẤT (đã có chỉ mục theo `at`), không đọc cả bảng
  const auditP = scope.audit ? (full ? selectOptional("audit_logs") : selectRecentAudit()) : Promise.resolve([] as SbRow[]);
  // Một người (trường hợp phổ biến nhất: giảng viên mở trang): hồ sơ có cùng id với tài khoản nên đọc SONG SONG, không chờ tài khoản về rồi mới đọc
  const oneProfileP = !full && scope.userId !== undefined ? selectRows("profiles", `id=eq.${enc(scope.userId)}`) : null;
  const users = full ? await selectAll("users") : await selectUsers(scope);
  const [profiles, notifications, audit, settings] = await Promise.all([
    full
      ? selectAll("profiles")
      : oneProfileP
        ? oneProfileP.then((rows) => (users.length ? rows : []))
        : users.length
          ? selectByIds("profiles", users.map((r) => r.id))
          : Promise.resolve([] as SbRow[]),
    full
      ? selectAll("notifications")
      : scope.notificationIds?.length
        ? selectByIds("notifications", scope.notificationIds)
        : scope.notifications && scope.userId
        ? sb(`notifications?select=id,data&data->>userId=eq.${enc(scope.userId)}&order=data->>createdAt.desc&limit=200`).then((r) => r.json() as Promise<SbRow[]>)
        : Promise.resolve([] as SbRow[]),
    auditP,
    settingsP,
  ]);
  if (full && !users.length && !profiles.length && !notifications.length && process.env.SEED_DEMO === "1") {
    const seeded = firstRun();
    await saveSb(empty(), seeded);
    return seeded;
  }
  return {
    users: users.map((r) => r.data as User),
    profiles: Object.fromEntries(profiles.map((r) => [r.id, withDefaults(r.data as Profile)])),
    notifications: (notifications.map((r) => r.data as Notification)).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    ),
    audit: audit.map((r) => r.data as AuditEntry).sort((a, b) => b.at.localeCompare(a.at)),
    settings: Object.fromEntries(settings.map((r) => [r.id, r.data as SchoolSettings])),
  };
}

/** Chỉ ghi những bản ghi mới hoặc đã thay đổi. */
async function saveSb(before: DB, after: DB) {
  const a = toRows(before);
  const b = toRows(after);
  for (const table of ["users", "profiles", "notifications", "audit_logs", "school_settings"] as Table[]) {
    const changed: SbRow[] = [];
    b[table].forEach((json, id) => {
      if (a[table].get(id) !== json) changed.push({ id, data: JSON.parse(json) });
    });
    if (!changed.length) continue;
    try {
      await upsert(table, changed);
    } catch (e) {
      if (table === "school_settings") throw new Error("Chưa tạo bảng school_settings — hãy chạy lại supabase/schema.sql.");
      if (table !== "audit_logs") throw e; // nhật ký là phụ: không chặn thao tác chính
    }
  }
}

// ------------------------------------------------------------------ public
function assertConfigured() {
  if (!hasSupabase() && process.env.VERCEL) {
    throw new Error("Chưa cấu hình SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY — Vercel không lưu được file dữ liệu.");
  }
}

async function load(scope: Scope): Promise<DB> {
  assertConfigured();
  return hasSupabase() ? loadSb(scope) : narrow(await loadFile(), scope);
}

/**
 * Kiểm tra kết nối cơ sở dữ liệu bằng một truy vấn rất nhẹ (1 dòng). Dùng cho `/api/health`: một lịch ping định kỳ
 * giữ cho Supabase gói Free không tự tạm dừng sau một tuần không có truy cập.
 */
export async function pingDb(): Promise<"supabase" | "file"> {
  assertConfigured();
  if (!hasSupabase()) return "file";
  await sb("users?select=id&limit=1");
  return "supabase";
}

/**
 * Đọc dữ liệu theo `scope` (xem `Scope`): chỉ tải đúng phần cần. Không truyền `scope` = tải toàn bộ.
 * Nhật ký (`db.audit`) chỉ có khi `scope.audit` (trên Supabase là cả một bảng).
 */
export async function readDb(scope: Scope = {}): Promise<DB> {
  await (g.__dbQueue ?? Promise.resolve());
  return load(scope);
}

/**
 * Đọc–sửa–ghi tuần tự trong cùng một tiến trình để tránh đua dữ liệu giữa các request.
 * `scope` thu hẹp phần được tải (Supabase chỉ ghi lại những dòng đã tải và thay đổi). Backend file luôn chạy trên toàn bộ dữ liệu.
 */
export function mutateDb<T>(fn: (db: DB) => T | Promise<T>, scope: Scope = {}): Promise<T> {
  const run = async () => {
    const db = hasSupabase() ? await load(scope) : await loadFile();
    const before: DB = hasSupabase() ? (JSON.parse(JSON.stringify(db)) as DB) : empty();
    const result = await fn(db);
    if (hasSupabase()) await saveSb(before, db);
    else await saveFile(db);
    return result;
  };
  const next = (g.__dbQueue ?? Promise.resolve()).then(run, run);
  g.__dbQueue = next.catch(() => undefined);
  return next;
}

/** Ghi nhật ký thao tác của admin (chỉ các dòng mới được ghi xuống DB; cắt còn 2000 dòng gần nhất trong bộ nhớ làm việc). */
export function logAudit(db: DB, actor: { id: string; email: string }, action: string, target = "", detail = "", schoolId?: string) {
  db.audit.unshift({
    id: uid(),
    actorId: actor.id,
    actorEmail: actor.email,
    action,
    target,
    detail,
    ...(schoolId ? { schoolId } : {}),
    at: new Date().toISOString(),
  });
  if (db.audit.length > 2000) db.audit.length = 2000;
}

/** `id` cố định (tuỳ chọn) để một thông báo chỉ được tạo một lần cho cùng một sự kiện. */
export function addNotification(db: DB, userId: string, title: string, body: string, id?: string) {
  db.notifications.unshift({
    id: id ?? uid(),
    userId,
    title,
    body,
    createdAt: new Date().toISOString(),
    read: false,
  });
}
