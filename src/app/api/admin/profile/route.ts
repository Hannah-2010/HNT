import type { NextRequest } from "next/server";
import { canView, maskProfile, seesSensitive } from "@/lib/access";
import { logAudit, mutateDb, readDb } from "@/lib/db";
import { emptyProfile } from "@/lib/rules";
import { apiUser, json, schoolOf, unauthorized } from "@/lib/session";

/**
 * Xem hồ sơ của một giảng viên trong phạm vi quản lý.
 * Quản lý đơn vị / nhà phát triển (đang được cấp hỗ trợ): bỏ thông tin cá nhân nhạy cảm (`masked: true`). Admin trường: thấy đủ, mỗi lần xem ghi nhật ký.
 */
export async function GET(req: NextRequest) {
  const me = await apiUser({ roles: ["admin", "manager"], support: true });
  if (!me) return unauthorized();
  const id = req.nextUrl.searchParams.get("id");
  const db = await readDb({ userId: id ?? "" }); // chỉ đọc đúng hồ sơ được mở
  const user = db.users.find((u) => u.id === id);
  if (!user || !canView(me, { user, profile: db.profiles[user.id] })) return json({ error: "Không tìm thấy" }, 404);
  const profile = db.profiles[user.id] ?? emptyProfile(user.name, user.email, schoolOf(user).name);
  // Quản lý đơn vị và nhà phát triển (hỗ trợ tạm thời): thông tin cá nhân bị ẩn. Nhà phát triển mỗi lần xem đều ghi nhật ký.
  if (!seesSensitive(me, user.id)) {
    if (me.role === "developer") await mutateDb((d) => logAudit(d, me, "view:profile", user.email, "hỗ trợ kỹ thuật", user.schoolId), { none: true });
    return json({ user, profile: maskProfile(profile), masked: true });
  }
  if (user.id !== me.id) await mutateDb((d) => logAudit(d, me, "view:profile", user.email), { none: true });
  return json({ user, profile, masked: false });
}
