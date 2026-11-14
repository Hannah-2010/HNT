import type { DB } from "./db";
import { highestQualification } from "./rules";
import { canView, inScope } from "./access";
import type { Scope } from "./db";
import { getSchool } from "./schools";
import type { Profile, User } from "./types";

export interface Row {
  id: string;
  name: string;
  email: string;
  role: User["role"];
  /** Phạm vi quản lý (chỉ có với role "manager"). */
  scope?: User["scope"];
  status: User["status"];
  faculty: string;
  department: string;
  highest: string;
  highestSince: string;
  pubCount: number;
  needs: string[];
  directions: string[];
  createdAt: string;
}

export function summarize(u: User, p?: Profile): Row {
  const needs: string[] = [];
  if (p?.extra.visiting) needs.push("Thỉnh giảng");
  if (p?.extra.consulting) needs.push("Tư vấn doanh nghiệp");
  if (p?.extra.research) needs.push("Nghiên cứu");
  const h = p ? highestQualification(p) : { label: "—", since: "" };
  return {
    id: u.id,
    name: p?.basic.fullName || u.name,
    email: u.email,
    role: u.role,
    scope: u.scope,
    status: u.status,
    faculty: p?.basic.faculty || u.faculty || "",
    department: p?.basic.department || "",
    highest: h.label,
    highestSince: h.since,
    pubCount: p?.publications.length ?? 0,
    needs,
    directions: p?.extra.researchDirections ?? [],
    createdAt: u.createdAt,
  };
}

export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");

/**
 * Phạm vi tải dữ liệu cho người xem: chỉ tải người dùng của trường mình (nhà phát triển đang được hỗ trợ: trường được cấp).
 * Luôn có `schoolId` cụ thể — tuyệt đối không để trống, vì phạm vi rỗng nghĩa là tải toàn bộ.
 */
export const schoolScope = (viewer: Pick<User, "role" | "schoolId" | "supportSchools">): Scope => ({
  schoolId: getSchool(viewer.role === "developer" ? (viewer.supportSchools?.[0] ?? viewer.schoolId) : viewer.schoolId).id,
});

/**
 * Danh sách hồ sơ mà `viewer` được phép thấy: admin trường = cả trường; quản lý đơn vị = chỉ khoa/bộ môn trong phạm vi.
 * Tài khoản developer không bao giờ xuất hiện. (Phân quyền ở `lib/access.ts`.)
 */
export function allRows(db: DB, viewer: Pick<User, "id" | "role" | "email" | "schoolId" | "scope">): { row: Row; profile?: Profile }[] {
  return db.users
    .filter((u) => canView(viewer, { user: u, profile: db.profiles[u.id] }))
    // Quản lý đơn vị: số liệu chỉ tính đơn vị được giao (kể cả chính họ, nếu ngoài đơn vị thì không tính)
    .filter((u) => viewer.role !== "manager" || inScope(viewer.scope, { faculty: db.profiles[u.id]?.basic.faculty ?? u.faculty, department: db.profiles[u.id]?.basic.department }))
    .map((u) => ({ row: summarize(u, db.profiles[u.id]), profile: db.profiles[u.id] }));
}

export function csv(rows: (string | number)[][]): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}
