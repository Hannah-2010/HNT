import type { DB } from "./db";
import { getSchool, type School } from "./schools";
import type { SchoolSettings } from "./types";

/**
 * Cấu hình hiệu lực của một trường = mặc định trong code (`lib/schools.ts`) ghi đè bằng cấu hình admin trường đã lưu
 * trong database (`db.settings`). Mọi nơi cần danh sách khoa/bộ môn/Bộ chủ quản phải đọc qua đây, không đọc thẳng `School`.
 */
export interface EffectiveSchool extends School {
  /** Khoa → danh sách bộ môn chuẩn. Khoa không có mục thì bộ môn nhập tự do. */
  departments: Record<string, string[]>;
}

export const settingsOf = (db: Pick<DB, "settings">, schoolId?: string | null): SchoolSettings =>
  db.settings?.[getSchool(schoolId).id] ?? {};

export function effectiveSchool(db: Pick<DB, "settings">, schoolId?: string | null): EffectiveSchool {
  const base = getSchool(schoolId);
  const s = settingsOf(db, base.id);
  const faculties = s.faculties?.length ? s.faculties : base.faculties;
  // Chỉ giữ danh sách bộ môn của khoa còn tồn tại
  const departments = Object.fromEntries(Object.entries(s.departments ?? {}).filter(([f, list]) => faculties.includes(f) && list.length));
  return { ...base, faculties, departments, ministry: s.ministry ?? base.ministry };
}

/** Bộ môn có nằm trong danh sách chuẩn của khoa không (khoa chưa có danh sách → luôn hợp lệ). */
export function departmentAllowed(school: EffectiveSchool, faculty: string, department: string): boolean {
  const list = school.departments[faculty];
  return !list || !department || list.includes(department);
}
