import type { NextRequest } from "next/server";
import { allRows, schoolScope } from "@/lib/admin";
import { logAudit, mutateDb, readDb } from "@/lib/db";
import { effectiveSchool, settingsOf } from "@/lib/school-config";
import { getSchool } from "@/lib/schools";
import { adminSensitive, apiUser, json, unauthorized } from "@/lib/session";
import { listAgencies } from "@/lib/universities";

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();

/** Chuẩn hoá một danh sách tên: bỏ trống, cắt khoảng trắng, bỏ trùng (không phân biệt dấu/hoa thường). */
function cleanList(v: unknown, max: number, maxLen = 120): string[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    const t = String(x ?? "").replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (t.length > maxLen) return null;
    if (seen.has(fold(t))) continue;
    seen.add(fold(t));
    out.push(t);
  }
  return out.length <= max ? out : null;
}

/** Cấu hình trường đang áp dụng + mức sử dụng hiện tại (để admin biết khoa/bộ môn nào đang có giảng viên). */
export async function GET() {
  const me = await apiUser({ admin: true });
  if (!me) return unauthorized();
  const db = await readDb(schoolScope(me));
  const eff = effectiveSchool(db, me.schoolId);
  const rows = allRows(db, me).filter(({ row }) => row.status !== "rejected");
  const facultyCounts: Record<string, number> = {};
  const deptCounts: Record<string, number> = {};
  for (const { row } of rows) {
    if (row.faculty) facultyCounts[row.faculty] = (facultyCounts[row.faculty] ?? 0) + 1;
    if (row.faculty && row.department.trim()) {
      const k = `${row.faculty}|${row.department.trim()}`;
      deptCounts[k] = (deptCounts[k] ?? 0) + 1;
    }
  }
  // Bộ môn giảng viên đang dùng nhưng chưa có trong danh sách chuẩn của khoa (để admin thêm vào/chuẩn hoá)
  const unlisted = Object.entries(deptCounts)
    .map(([k, count]) => {
      const i = k.indexOf("|");
      return { faculty: k.slice(0, i), department: k.slice(i + 1), count };
    })
    .filter((x) => eff.departments[x.faculty] && !eff.departments[x.faculty].includes(x.department));
  return json({
    id: eff.id,
    name: eff.name,
    defaults: { faculties: getSchool(me.schoolId).faculties, ministry: getSchool(me.schoolId).ministry },
    current: { faculties: eff.faculties, departments: eff.departments, ministry: eff.ministry },
    ministryCustomized: settingsOf(db, me.schoolId).ministry !== undefined,
    support: (() => {
      const s = settingsOf(db, me.schoolId);
      const active = Boolean(s.supportUntil && Date.parse(s.supportUntil) > Date.now());
      return { active, until: active ? s.supportUntil : null, by: active ? s.supportBy : null };
    })(),
    usage: { facultyCounts, deptCounts, unlisted },
    agencies: listAgencies(),
  });
}

interface PutBody {
  faculties?: unknown;
  departments?: unknown;
  /** Chuỗi = cơ quan chủ quản ("" = không có); null = quay về mặc định của trường. */
  ministry?: string | null;
}

/** Lưu cấu hình trường (yêu cầu đăng nhập gần đây, ghi nhật ký). */
export async function PUT(req: NextRequest) {
  const gate = await adminSensitive();
  if (gate.res) return gate.res;
  const admin = gate.user;
  const body = (await req.json().catch(() => null)) as PutBody | null;
  if (!body) return json({ error: "Dữ liệu không hợp lệ" }, 400);

  const result = await mutateDb((db) => {
    const cur = settingsOf(db, admin.schoolId);
    const next = { ...cur };

    if (body.faculties !== undefined) {
      const list = cleanList(body.faculties, 80);
      if (!list || list.length === 0) return { error: "Danh sách khoa không hợp lệ (cần ít nhất 1 khoa, mỗi tên ≤ 120 ký tự).", code: 422 as const };
      // Không được bỏ khoa đang có giảng viên: sẽ làm mất liên kết hồ sơ
      const inUse = new Set(allRows(db, admin).map(({ row }) => row.faculty).filter(Boolean));
      const missing = [...inUse].filter((f) => !list.includes(f));
      if (missing.length) return { error: `Không thể bỏ khoa đang có giảng viên: ${missing.join(", ")}.`, code: 422 as const };
      next.faculties = list;
    }
    const faculties = next.faculties?.length ? next.faculties : getSchool(admin.schoolId).faculties;

    if (body.departments !== undefined) {
      const src = body.departments as Record<string, unknown> | null;
      if (!src || typeof src !== "object" || Array.isArray(src)) return { error: "Danh sách bộ môn không hợp lệ.", code: 422 as const };
      const departments: Record<string, string[]> = {};
      for (const [fac, v] of Object.entries(src)) {
        if (!faculties.includes(fac)) return { error: `Khoa “${fac}” không thuộc danh sách khoa.`, code: 422 as const };
        const list = cleanList(v, 100);
        if (!list) return { error: `Danh sách bộ môn của “${fac}” không hợp lệ (tối đa 100, mỗi tên ≤ 120 ký tự).`, code: 422 as const };
        if (list.length) departments[fac] = list;
      }
      next.departments = departments;
    }

    if (body.ministry !== undefined) {
      if (body.ministry === null) delete next.ministry;
      else {
        const m = String(body.ministry).replace(/\s+/g, " ").trim();
        if (m.length > 150) return { error: "Tên cơ quan chủ quản quá dài.", code: 422 as const };
        next.ministry = m.toUpperCase();
      }
    }

    next.updatedAt = new Date().toISOString();
    db.settings[getSchool(admin.schoolId).id] = next;
    logAudit(db, admin, "school:update", getSchool(admin.schoolId).id, Object.keys(body).join(", "));
    return { ok: true as const };
  }, schoolScope(admin));

  if ("error" in result) return json({ error: result.error }, result.code);
  return json({ ok: true });
}
