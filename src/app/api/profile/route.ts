import type { NextRequest } from "next/server";
import { mutateDb, readDb } from "@/lib/db";
import { emptyProfile, uid, validateProfile } from "@/lib/rules";
import { departmentAllowed, effectiveSchool } from "@/lib/school-config";
import { apiUser, json, schoolOf, unauthorized } from "@/lib/session";
import type { Profile } from "@/lib/types";

const MAX_STR = 4000; // một ô chữ (tóm tắt, ghi chú) không dài quá mức này
const MAX_LIST = 400; // mỗi danh sách (công bố, đề tài…) tối đa từng này dòng — tránh bản ghi jsonb phình to

/**
 * Làm sạch dữ liệu thô từ trình duyệt: chỉ giữ chuỗi (cắt ngắn), số hữu hạn, boolean, mảng và đối tượng thuần (sâu tối đa 4 cấp).
 * Chặn giá trị kiểu lạ (hàm, đối tượng lồng quá sâu, chuỗi khổng lồ) lọt vào DB rồi làm hỏng việc hiển thị/xuất lý lịch.
 */
function clean(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return v.slice(0, MAX_STR);
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "boolean" || v === null) return v;
  if (depth >= 4) return undefined;
  if (Array.isArray(v)) return v.slice(0, MAX_LIST).map((x) => clean(x, depth + 1)).filter((x) => x !== undefined);
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v).slice(0, 80)) {
      const c = clean(x, depth + 1);
      if (c !== undefined) o[k] = c;
    }
    return o;
  }
  return undefined;
}

/** Danh sách bản ghi: chỉ nhận đối tượng, bảo đảm mỗi dòng có `id` chuỗi (thiếu thì cấp mới) để sửa/xoá không bị lẫn dòng. */
const arr = <T extends { id: string }>(v: unknown): T[] =>
  Array.isArray(v)
    ? (v.filter((x) => x && typeof x === "object") as T[]).map((x) => ({ ...x, id: typeof x.id === "string" && x.id ? x.id.slice(0, 64) : uid() }))
    : [];

/** Thông tin cơ bản: mọi trường là chuỗi; các trường có tập giá trị cố định thì ép về giá trị hợp lệ. */
function cleanBasic(input: unknown, base: Profile["basic"]): Profile["basic"] {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...base };
  for (const k of Object.keys(base)) if (typeof src[k] === "string") out[k] = (src[k] as string).slice(0, 1000);
  out.gender = out.gender === "Nữ" ? "Nữ" : "Nam";
  if (!["", "Phó giáo sư", "Giáo sư"].includes(out.academicTitle as string)) out.academicTitle = "";
  return out as unknown as Profile["basic"];
}

function normalize(raw: Partial<Profile>, base: Profile): Profile {
  const input = (clean(raw) ?? {}) as Partial<Profile>;
  const ex = (input.extra ?? {}) as Partial<Profile["extra"]>;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 50) : []);
  return {
    basic: cleanBasic(input.basic, base.basic),
    degrees: arr(input.degrees),
    languages: arr(input.languages),
    work: arr(input.work),
    projects: arr(input.projects),
    publications: arr(input.publications),
    awards: arr(input.awards),
    subjects: arr(input.subjects),
    extra: {
      visiting: Boolean(ex.visiting),
      consulting: Boolean(ex.consulting),
      research: Boolean(ex.research),
      council: Boolean(ex.council),
      mentor: Boolean(ex.mentor),
      visitingFields: strs(ex.visitingFields),
      researchDirections: strs(ex.researchDirections),
    },
    online: {
      ...base.online,
      ...(input.online ?? {}),
      bio: String(input.online?.bio ?? "").slice(0, 2000),
      others: arr<{ id: string; label: string; url: string }>(input.online?.others).slice(0, 20),
    },
    updatedAt: new Date().toISOString(),
  };
}

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const db = await readDb({ userId: user.id });
  return json({ user, profile: db.profiles[user.id] ?? emptyProfile(user.name, user.email, schoolOf(user).name) });
}

export async function PUT(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const body = (await req.json().catch(() => null)) as Partial<Profile> | null;
  if (!body) return json({ error: "Dữ liệu không hợp lệ" }, 400);

  const result = await mutateDb((db) => {
    const school = effectiveSchool(db, user.schoolId);
    const base = emptyProfile(user.name, user.email, school.name);
    const profile = normalize(body, base);
    const errors = validateProfile(profile);
    // Khoa phải thuộc danh sách khoa của trường (giữ nguyên giá trị cũ đã lưu nếu không đổi).
    const fac = profile.basic.faculty;
    if (fac && !school.faculties.includes(fac) && fac !== db.profiles[user.id]?.basic.faculty) {
      errors.push("Khoa không thuộc danh sách khoa của trường bạn.");
    }
    // Bộ môn: nếu trường đã có danh sách chuẩn cho khoa này thì phải chọn trong danh sách (giữ nguyên giá trị cũ đã lưu nếu không đổi).
    const dep = profile.basic.department.trim();
    if (dep && !departmentAllowed(school, fac, dep) && dep !== db.profiles[user.id]?.basic.department.trim()) {
      errors.push("Bộ môn không thuộc danh sách bộ môn của khoa — hãy chọn trong danh sách.");
    }
    if (errors.length) return { errors, profile: null };
    db.profiles[user.id] = profile;
    const u = db.users.find((x) => x.id === user.id);
    if (u) u.faculty = profile.basic.faculty || u.faculty;
    return { errors: [] as string[], profile };
  }, { userId: user.id });
  if (!result.profile) return json({ error: result.errors.join(" "), errors: result.errors }, 422);
  return json({ profile: result.profile });
}
