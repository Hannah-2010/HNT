import "server-only";
import { getSchool } from "./schools";
import { adminDomainOk, sameSchool } from "./session";
import type { Profile, Role, Scope, User } from "./types";

/**
 * Phân quyền xem dữ liệu giảng viên — MỘT nơi duy nhất (mọi route admin/quản lý dùng các hàm này).
 *
 *  | Vai trò   | Phạm vi                     | Thông tin nhạy cảm            |
 *  | user      | chỉ chính mình              | đầy đủ                        |
 *  | manager   | giảng viên trong `scope`    | ẨN (xem `maskProfile`)        |
 *  | admin     | toàn trường                 | đầy đủ, mỗi lần xem ghi nhật ký |
 *  | developer | không có; chỉ khi admin trường bật "hỗ trợ kỹ thuật tạm thời" thì xem được cả trường (có hạn) | ẨN, mỗi lần xem ghi nhật ký |
 */
type Who = Pick<User, "id" | "role" | "email" | "schoolId" | "scope" | "supportSchools">;

export const isSchoolAdmin = (u: Pick<User, "role" | "email">) => u.role === "admin" && adminDomainOk(u.email);
export const isUnitManager = (u: Pick<User, "role" | "scope">) => u.role === "manager" && Boolean(u.scope?.faculty);
export const isDeveloper = (u: Pick<User, "role">) => u.role === "developer";
/** Nhà phát triển đang được admin trường cho phép hỗ trợ kỹ thuật (còn hạn) ở ít nhất một trường. */
export const isSupportDeveloper = (u: Pick<User, "role" | "supportSchools">) => u.role === "developer" && Boolean(u.supportSchools?.length);
/** Được dùng bảng quản trị để xem giảng viên (admin trường, quản lý đơn vị, hoặc nhà phát triển đang được cấp hỗ trợ). */
export const canManageUsers = (u: Pick<User, "role" | "email" | "scope" | "supportSchools">) => isSchoolAdmin(u) || isUnitManager(u) || isSupportDeveloper(u);

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();

/** Giảng viên có nằm trong phạm vi của quản lý không (khoa khớp; nếu scope có bộ môn thì bộ môn cũng phải khớp). */
export function inScope(scope: Scope | undefined, target: { faculty?: string; department?: string }): boolean {
  if (!scope?.faculty) return false;
  if (fold(target.faculty ?? "") !== fold(scope.faculty)) return false;
  return !scope.department || fold(target.department ?? "") === fold(scope.department);
}

/** Người xem `viewer` có được thấy hồ sơ (đã có user + profile) của `target` không. Developer: không bao giờ. */
export function canView(
  viewer: Who,
  target: { user: Pick<User, "id" | "schoolId" | "role">; profile?: Pick<Profile, "basic"> },
): boolean {
  if (target.user.role === "developer") return false; // tài khoản nhà phát triển không bao giờ nằm trong danh sách hồ sơ
  if (isDeveloper(viewer)) {
    // Chỉ trường đang bật hỗ trợ kỹ thuật tạm thời; luôn ở chế độ ẩn thông tin cá nhân (xem `seesSensitive`).
    return Boolean(viewer.supportSchools?.includes(getSchool(target.user.schoolId).id));
  }
  if (viewer.id === target.user.id) return true;
  if (!sameSchool(viewer, target.user)) return false;
  if (isSchoolAdmin(viewer)) return true;
  if (isUnitManager(viewer)) {
    return inScope(viewer.scope, { faculty: target.profile?.basic.faculty, department: target.profile?.basic.department });
  }
  return false;
}

/** Các trường thông tin cá nhân nhạy cảm: quản lý đơn vị không được thấy. */
export const SENSITIVE_BASIC = [
  "birthDate",
  "citizenId",
  "citizenIssuedDate",
  "citizenIssuedPlace",
  "phoneOffice",
  "phoneHome",
  "phoneMobile",
  "fax",
  "address",
  "addressMapUrl",
] as const;

/** Bản hồ sơ đã xoá thông tin nhạy cảm (dùng khi quản lý đơn vị xem/xuất hồ sơ của người khác). */
export function maskProfile(p: Profile): Profile {
  const basic = { ...p.basic };
  for (const k of SENSITIVE_BASIC) basic[k] = "";
  return { ...p, basic };
}

/** Người xem có thấy thông tin nhạy cảm của `target` không: chính chủ và admin trường (có ghi nhật ký) thì có. */
export function seesSensitive(viewer: Who, targetId: string): boolean {
  return viewer.id === targetId || isSchoolAdmin(viewer);
}

export type { Role };
