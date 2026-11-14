import { readDb } from "@/lib/db";
import { listSchools, getSchool } from "@/lib/schools";
import { apiUser, json, unauthorized } from "@/lib/session";

/**
 * Số liệu hệ thống cho nhà phát triển: CHỈ số lượng theo trường, không có tên, email hay nội dung hồ sơ nào.
 */
export async function GET() {
  const me = await apiUser({ roles: ["developer"] });
  if (!me) return unauthorized();
  const db = await readDb();
  const schools = listSchools().map((s) => {
    const members = db.users.filter((u) => u.role !== "developer" && getSchool(u.schoolId).id === s.id);
    const ids = new Set(members.map((u) => u.id));
    const profiles = Object.entries(db.profiles).filter(([id]) => ids.has(id));
    return {
      id: s.id,
      name: s.shortName,
      users: members.length,
      admins: members.filter((u) => u.role === "admin").length,
      managers: members.filter((u) => u.role === "manager").length,
      locked: members.filter((u) => u.status === "locked").length,
      profiles: profiles.length,
      publications: profiles.reduce((n, [, p]) => n + p.publications.length, 0),
    };
  });
  return json({ schools, storage: process.env.SUPABASE_URL ? "supabase" : "file" });
}
