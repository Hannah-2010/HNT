import type { NextRequest } from "next/server";
import { allRows, csv, fold, schoolScope } from "@/lib/admin";
import { effectiveSchool } from "@/lib/school-config";
import { addNotification, logAudit, mutateDb, readDb } from "@/lib/db";
import { adminDomainOk, adminEmails, adminSensitive, apiUser, json, sameSchool, unauthorized } from "@/lib/session";
import type { Role, Scope, Status } from "@/lib/types";

const NEEDS: Record<string, string> = {
  visiting: "Thỉnh giảng",
  consulting: "Tư vấn doanh nghiệp",
  research: "Nghiên cứu",
};

/** Danh sách + lọc + tìm kiếm thông minh (tên GV, email, đơn vị, tên bài báo, từ khoá đề tài). */
export async function GET(req: NextRequest) {
  const me = await apiUser({ roles: ["admin", "manager"], support: true });
  if (!me) return unauthorized();
  const q = req.nextUrl.searchParams;
  const status = q.get("status");
  const faculty = q.get("faculty");
  const role = q.get("role");
  const need = q.get("need");
  const keyword = fold(q.get("q")?.trim() ?? "");

  const db = await readDb(schoolScope(me));
  let list = allRows(db, me); // quản lý đơn vị: chỉ khoa/bộ môn trong phạm vi
  if (status) list = list.filter((x) => x.row.status === status);
  if (faculty) list = list.filter((x) => x.row.faculty === faculty);
  if (role) list = list.filter((x) => x.row.role === role);
  if (need && NEEDS[need]) list = list.filter((x) => x.row.needs.includes(NEEDS[need]));

  const envAdmins = adminEmails();
  const rows = list
    .map(({ row, profile }) => {
      if (!keyword) return { row, hit: "" };
      const hay: [string, string][] = [
        ["Tên giảng viên", row.name],
        ["Email", row.email],
        ["Đơn vị công tác", `${row.faculty} ${row.department} ${profile?.basic.workUnit ?? ""}`],
        ...(profile?.publications.map((p): [string, string] => ["Bài báo", `${p.title} ${p.authors}`]) ?? []),
        ...(profile?.projects.map((p): [string, string] => ["Đề tài", p.name]) ?? []),
        ...(profile?.extra.researchDirections.map((d): [string, string] => ["Hướng nghiên cứu", d]) ?? []),
        ...(profile?.subjects.map((s): [string, string] => ["Môn giảng dạy", s.name]) ?? []),
      ];
      const found = hay.find(([, text]) => fold(text).includes(keyword));
      return found ? { row, hit: `${found[0]}: ${found[1].trim()}` } : null;
    })
    .filter((x): x is { row: (typeof list)[number]["row"]; hit: string } => x !== null)
    .map((x) => ({
      ...x.row,
      hit: x.hit,
      self: x.row.id === me.id,
      // Email nằm trong ADMIN_EMAILS (biến môi trường): luôn là admin, không gỡ được từ giao diện
      envAdmin: envAdmins.includes(x.row.email.toLowerCase()),
    }));

  if (q.get("format") === "csv") {
    await mutateDb((d) => logAudit(d, me, "export:users-csv", "", `${rows.length} dòng`), { none: true });
    // Danh sách ghép cặp: chỉ thông tin căn bản, KHÔNG có thông tin liên lạc.
    const body = csv([
      ["Họ tên", "Học vị/Chức danh cao nhất", "Khoa", "Bộ môn", "Nhu cầu", "Hướng nghiên cứu", "Số công bố"],
      ...rows.map((r) => [r.name, r.highest, r.faculty, r.department, r.needs.join("; "), r.directions.join("; "), r.pubCount]),
    ]);
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="danh-sach-giang-vien.csv"',
      },
    });
  }
  return json({ rows });
}

interface PatchBody {
  id?: string;
  status?: Status;
  role?: Role;
  /** Phạm vi khi cấp vai trò "manager" (quản lý đơn vị). */
  scope?: Scope;
  /** Chuyển quyền: cấp admin cho `id` và gỡ quyền admin của người thực hiện. */
  transfer?: boolean;
  /** Bước xác nhận bảo mật: phải gõ đúng email của tài khoản bị thay đổi quyền. */
  confirmEmail?: string;
}

/** Khoá/mở khoá tài khoản; cấp, gỡ, chuyển quyền admin (yêu cầu đăng nhập gần đây + xác nhận email + ghi nhật ký). */
export async function PATCH(req: NextRequest) {
  const gate = await adminSensitive();
  if (gate.res) return gate.res;
  const admin = gate.user;
  const body = (await req.json().catch(() => ({}))) as PatchBody;
  if (!body.id) return json({ error: "Thiếu id" }, 400);

  const roleChange = body.transfer || body.role === "admin" || body.role === "user" || body.role === "manager";
  if (body.id === admin.id && !roleChange) {
    return json({ error: "Không thể thay đổi trạng thái tài khoản của chính bạn" }, 400);
  }

  const labels: Record<Status, string> = {
    approved: "đã được mở khoá/kích hoạt",
    rejected: "bị từ chối",
    locked: "đã bị khoá",
    pending: "được chuyển về trạng thái chờ",
  };
  const envAdmins = adminEmails();

  const result = await mutateDb((db) => {
    const u = db.users.find((x) => x.id === body.id);
    if (!u || !sameSchool(u, admin) || u.role === "developer") return { error: "Không tìm thấy người dùng", code: 404 as const };

    if (roleChange) {
      if (!body.confirmEmail || body.confirmEmail.trim().toLowerCase() !== u.email.toLowerCase()) {
        return { error: "Cần nhập đúng email của tài khoản này để xác nhận thay đổi quyền.", code: 400 as const };
      }
      if (body.role === "manager") {
        // Quản lý đơn vị: chọn khoa (bắt buộc, thuộc danh sách khoa của trường) và tuỳ chọn bộ môn.
        if (u.status !== "approved") return { error: "Chỉ cấp quyền cho tài khoản đang hoạt động (không bị khoá).", code: 400 as const };
        if (u.role === "admin") return { error: "Hãy gỡ quyền admin của tài khoản này trước khi đặt làm quản lý đơn vị.", code: 400 as const };
        const faculty = String(body.scope?.faculty ?? "").trim();
        if (!effectiveSchool(db, admin.schoolId).faculties.includes(faculty)) return { error: "Hãy chọn khoa thuộc trường.", code: 422 as const };
        const department = String(body.scope?.department ?? "").trim();
        const scope: Scope = department ? { faculty, department } : { faculty };
        u.role = "manager";
        u.scope = scope;
        const unit = department ? `${department} / ${faculty}` : faculty;
        logAudit(db, admin, "role:→manager", u.email, unit);
        addNotification(db, u.id, "Quyền quản lý đơn vị", `Bạn được cấp quyền quản lý ${unit}. Bạn xem được thành tích khoa học của giảng viên trong đơn vị, không xem thông tin cá nhân.`);
        return { user: u };
      }
      const makeAdmin = body.transfer || body.role === "admin";
      if (makeAdmin) {
        if (u.status !== "approved") return { error: "Chỉ cấp quyền admin cho tài khoản đang hoạt động (không bị khoá).", code: 400 as const };
        if (!adminDomainOk(u.email)) return { error: "Email này không thuộc miền được phép làm admin (ADMIN_ALLOWED_DOMAIN).", code: 400 as const };
        if (body.transfer && u.id !== admin.id && envAdmins.includes(admin.email.toLowerCase())) {
          return { error: "Tài khoản của bạn nằm trong ADMIN_EMAILS nên không thể tự gỡ quyền từ giao diện. Hãy dùng “Cấp quyền admin”.", code: 400 as const };
        }
        if (u.role !== "admin") {
          u.role = "admin";
          delete u.scope;
          logAudit(db, admin, "role:user→admin", u.email, body.transfer ? "chuyển quyền" : "cấp quyền");
          addNotification(db, u.id, "Quyền quản trị", "Bạn đã được cấp quyền quản trị viên hệ thống.");
        }
        if (body.transfer && u.id !== admin.id) {
          const me = db.users.find((x) => x.id === admin.id);
          if (me) {
            me.role = "user";
            logAudit(db, admin, "role:admin→user", me.email, `chuyển quyền cho ${u.email}`);
          }
        }
      } else {
        if (u.id === admin.id) return { error: "Bạn không thể tự gỡ quyền admin của mình. Hãy dùng “Chuyển quyền admin”.", code: 400 as const };
        if (envAdmins.includes(u.email.toLowerCase())) {
          return { error: "Tài khoản này nằm trong ADMIN_EMAILS (biến môi trường) nên không gỡ quyền từ giao diện được.", code: 400 as const };
        }
        if (u.role === "admin") {
          u.role = "user";
          logAudit(db, admin, "role:admin→user", u.email);
          addNotification(db, u.id, "Quyền quản trị", "Quyền quản trị viên của bạn đã được gỡ.");
        } else if (u.role === "manager") {
          u.role = "user";
          delete u.scope;
          logAudit(db, admin, "role:manager→user", u.email);
          addNotification(db, u.id, "Quyền quản lý đơn vị", "Quyền quản lý đơn vị của bạn đã được gỡ.");
        }
      }
      if (!db.users.some((x) => x.role === "admin" && x.status === "approved" && sameSchool(x, admin))) {
        return { error: "Trường phải còn ít nhất một admin.", code: 400 as const };
      }
      return { user: u };
    }

    if (body.status && body.status in labels && body.status !== u.status) {
      logAudit(db, admin, `status:${u.status}→${body.status}`, u.email);
      u.status = body.status;
      addNotification(db, u.id, "Cập nhật tài khoản", `Tài khoản của bạn ${labels[body.status]}.`);
    }
    return { user: u };
  }, schoolScope(admin));

  if ("error" in result) return json({ error: result.error }, result.code);
  return json({ user: result.user });
}
