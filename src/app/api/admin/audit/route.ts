import { schoolScope } from "@/lib/admin";
import { readDb } from "@/lib/db";
import { getSchool } from "@/lib/schools";
import { apiUser, json, sameSchool, unauthorized } from "@/lib/session";

/** Nhật ký thao tác của admin (100 dòng gần nhất). */
export async function GET() {
  const me = await apiUser({ admin: true });
  if (!me) return unauthorized();
  const db = await readDb({ audit: true, ...schoolScope(me) });
  // Chỉ thấy nhật ký do admin cùng trường thực hiện.
  const mine = new Set(db.users.filter((u) => sameSchool(u, me)).map((u) => u.id));
  const school = getSchool(me.schoolId).id;
  // Thao tác có ghi rõ trường (vd. nhà phát triển xem hồ sơ khi được hỗ trợ) thì theo trường đó; còn lại theo trường của người thực hiện.
  // Dòng của "hệ thống" (sao lưu tự động theo lịch, actorId = "system") không thuộc trường nào: admin nào cũng cần thấy để biết sao lưu có chạy không.
  return json({ items: db.audit.filter((a) => (a.actorId === "system" ? true : a.schoolId ? getSchool(a.schoolId).id === school : mine.has(a.actorId))).slice(0, 100) });
}
