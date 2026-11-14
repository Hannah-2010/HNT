import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { mutateDb, readDb } from "./db";
import { uid } from "./rules";
import { DEFAULT_SCHOOL_ID, getSchool, schoolByEmail, type School } from "./schools";
import type { Role, User } from "./types";

/** Trường của một tài khoản (tài khoản cũ chưa gán thì là trường mặc định). */
export const schoolOf = (u: Pick<User, "schoolId">): School => getSchool(u.schoolId);
/** Hai tài khoản có cùng trường không (dùng để admin chỉ thấy người của trường mình). */
export const sameSchool = (a: Pick<User, "schoolId">, b: Pick<User, "schoolId">) => schoolOf(a).id === schoolOf(b).id;

const COOKIE = "hs_session";
const key = () => new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-insecure-secret");

export const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

/** Email nhà phát triển/vận hành (DEVELOPER_EMAILS): vai trò developer, không có quyền xem dữ liệu giảng viên. */
export const developerEmails = () =>
  (process.env.DEVELOPER_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export const googleConfigured = () =>
  Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const demoAllowed = () =>
  process.env.ALLOW_DEMO_LOGIN === "1" ||
  (process.env.NODE_ENV === "development" && !googleConfigured());

/** Tạo/ cập nhật tài khoản sau khi đăng nhập; tài khoản mới ở trạng thái Pending (trừ admin). */
export async function upsertUser(info: { email: string; name: string; picture?: string; schoolHint?: string }) {
  const email = info.email.toLowerCase();
  const isDev = developerEmails().includes(email);
  // Một email nằm trong cả hai danh sách thì là developer (không có quyền xem dữ liệu giảng viên).
  const isAdmin = !isDev && adminEmails().includes(email) && adminDomainOk(email);
  // Trường: nhận diện theo tên miền email; không khớp thì theo trường người dùng đã chọn ở trang đăng nhập.
  const schoolId = (schoolByEmail(email) ?? getSchool(info.schoolHint)).id;
  return mutateDb((db) => {
    let user = db.users.find((u) => u.email === email);
    if (!user) {
      user = {
        id: uid(),
        email,
        name: info.name || email,
        picture: info.picture,
        schoolId,
        role: isDev ? "developer" : isAdmin ? "admin" : "user",
        // Không cần duyệt lần đầu đăng nhập; admin vẫn có thể khoá tài khoản sau đó.
        status: "approved",
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
    } else {
      if (info.picture) user.picture = info.picture;
      if (isDev) {
        user.role = "developer";
        delete user.scope;
      } else if (user.role === "developer") user.role = "user"; // bị gỡ khỏi DEVELOPER_EMAILS
      else if (isAdmin) user.role = "admin";
      // Tài khoản "chờ duyệt" tạo trước khi bỏ bước duyệt: tự động chuyển sang đã duyệt
      if (user.status === "pending") user.status = "approved";
      // Tài khoản cũ chưa có trường: xếp theo tên miền, không khớp thì trường mặc định.
      if (!user.schoolId) user.schoolId = schoolByEmail(email)?.id ?? DEFAULT_SCHOOL_ID;
    }
    return user;
  }, { email }); // chỉ đọc/ghi đúng tài khoản này
}

/** Phiên admin ngắn hơn (8 giờ) so với giảng viên (7 ngày). */
export async function createSession(userId: string, role: Role = "user") {
  const seconds = role === "admin" || role === "developer" ? 60 * 60 * 8 : 60 * 60 * 24 * 7;
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(key());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1",
    path: "/",
    maxAge: seconds,
  });
}

/** Thao tác nhạy cảm của admin yêu cầu đã đăng nhập trong vòng 1 giờ gần nhất. */
export const FRESH_SECONDS = 60 * 60;

async function getAuth(): Promise<{ user: User; iat: number } | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  // Chỉ phiên hỏng/hết hạn mới coi là "chưa đăng nhập". Lỗi đọc CSDL (vd. Supabase tạm dừng) phải được ném tiếp
  // để trang lỗi báo đúng nguyên nhân — trước đây bị nuốt chung, người dùng bị đẩy về trang đăng nhập mà không hiểu vì sao.
  let payload: { uid?: unknown; iat?: unknown };
  try {
    payload = (await jwtVerify(token, key())).payload;
  } catch {
    return null;
  }
  const db = await readDb({ userId: String(payload.uid) }); // chỉ đọc đúng một người dùng, không đọc cả bảng
  const found = db.users.find((u) => u.id === payload.uid);
  if (!found) return null;
  // Nhà phát triển: chỉ có quyền xem hồ sơ ở những trường đang bật "hỗ trợ kỹ thuật tạm thời" (còn hạn).
  const user: User =
    found.role === "developer"
      ? { ...found, supportSchools: Object.entries(db.settings ?? {}).filter(([, s]) => s.supportUntil && Date.parse(s.supportUntil) > Date.now()).map(([id]) => id) }
      : found;
  return { user, iat: Number(payload.iat ?? 0) };
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getUser(): Promise<User | null> {
  return (await getAuth())?.user ?? null;
}

/** Dùng trong server component: bắt buộc đăng nhập + tài khoản không bị khoá. */
export async function requireApproved(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.status !== "approved") redirect("/pending");
  return user;
}

export const isAdminUser = (u: Pick<User, "role" | "email">) => u.role === "admin" && adminDomainOk(u.email);

export async function requireAdminPage(): Promise<User> {
  const user = await requireApproved();
  if (!isAdminUser(user)) redirect("/");
  return user;
}

/** Trang bảng quản trị: admin trường, quản lý đơn vị (có phạm vi) hoặc developer. */
export async function requireConsolePage(): Promise<User> {
  const user = await requireApproved();
  const ok = isAdminUser(user) || (user.role === "manager" && Boolean(user.scope?.faculty)) || user.role === "developer";
  if (!ok) redirect("/");
  return user;
}

/**
 * Dùng trong route handler: trả về user hoặc null.
 * `fresh: true` (chỉ admin): yêu cầu phiên đăng nhập mới (≤ 1 giờ) cho thao tác nhạy cảm.
 */
/** `admin: true` = chỉ admin trường; `roles` = một trong các vai trò liệt kê (vd. ["admin","manager"] cho bảng quản lý). */
export async function apiUser(opts: { admin?: boolean; fresh?: boolean; roles?: Role[]; support?: boolean } = {}): Promise<User | null> {
  const auth = await getAuth();
  const user = auth?.user;
  if (!auth || !user || user.status !== "approved") return null;
  if (opts.roles) {
    // `support: true` cho phép thêm nhà phát triển khi đang có trường bật hỗ trợ kỹ thuật tạm thời
    const supported = opts.support && user.role === "developer" && Boolean(user.supportSchools?.length);
    if (!opts.roles.includes(user.role) && !supported) return null;
    if (user.role === "admin" && !adminDomainOk(user.email)) return null;
    if (user.role === "manager" && !user.scope?.faculty) return null;
  }
  if (opts.admin && user.role !== "admin") return null;
  if (opts.admin && user.role === "admin" && !adminDomainOk(user.email)) return null;
  if (opts.fresh && Date.now() / 1000 - auth.iat > FRESH_SECONDS) return null;
  return user;
}

const approvedUntil = new Map<string, number>();

/**
 * Kiểm tra nhanh cho API chỉ trả dữ liệu CÔNG KHAI (vd. tra Q của tạp chí): chỉ cần chữ ký phiên hợp lệ (không đọc CSDL).
 * Trả null nếu không có phiên hợp lệ; ngược lại `check()` xác nhận tài khoản còn được duyệt — kết quả nhớ 30 giây nên các lần tra liên tiếp
 * không phải chờ CSDL, và có thể chạy SONG SONG với việc tra. (Tài khoản vừa bị khoá có thể còn tra được tối đa 30 giây — chấp nhận được với dữ liệu công khai.)
 */
export async function lightAuth(): Promise<{ check: () => Promise<boolean> } | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let uid = "";
  try {
    uid = String((await jwtVerify(token, key())).payload.uid);
  } catch {
    return null;
  }
  if ((approvedUntil.get(uid) ?? 0) > Date.now()) return { check: async () => true };
  return {
    check: async () => {
      const ok = Boolean(await apiUser());
      if (ok) {
        if (approvedUntil.size > 2000) approvedUntil.clear();
        approvedUntil.set(uid, Date.now() + 30_000);
      } else approvedUntil.delete(uid);
      return ok;
    },
  };
}

/** Nếu đặt ADMIN_ALLOWED_DOMAIN (vd. hcmute.edu.vn) thì chỉ email thuộc miền đó mới được quyền admin. */
export function adminDomainOk(email: string) {
  const ds = (process.env.ADMIN_ALLOWED_DOMAIN ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return !ds.length || ds.some((d) => email.toLowerCase().endsWith(`@${d}`));
}

/** Thao tác nhạy cảm của admin: trả {user} hoặc {res} (401 / yêu cầu đăng nhập lại). */
export async function adminSensitive(roles: Role[] = ["admin"]): Promise<{ user: User; res?: never } | { user?: never; res: Response }> {
  const any = await apiUser({ roles });
  if (!any) return { res: unauthorized() };
  const fresh = await apiUser({ roles, fresh: true });
  if (!fresh) return { res: needsReauth() };
  return { user: fresh };
}

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const unauthorized = () => json({ error: "Không có quyền truy cập" }, 401);
/** Phiên quá cũ cho thao tác nhạy cảm: giao diện sẽ yêu cầu đăng nhập lại. */
export const needsReauth = () =>
  json({ error: "Vì lý do bảo mật, vui lòng đăng nhập lại để thực hiện thao tác này.", reauth: true }, 401);
