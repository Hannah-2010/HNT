import type { NextRequest } from "next/server";
import { logAudit, mutateDb } from "@/lib/db";
import { settingsOf } from "@/lib/school-config";
import { getSchool } from "@/lib/schools";
import { adminSensitive, json } from "@/lib/session";

const MAX_HOURS = 72;

/**
 * Admin trường cho phép nhà phát triển hỗ trợ kỹ thuật trong một khoảng thời gian (1–72 giờ).
 * Trong thời gian này nhà phát triển xem được hồ sơ của trường (đã ẩn thông tin cá nhân), mỗi lần xem ghi nhật ký; hết hạn tự tắt.
 */
export async function POST(req: NextRequest) {
  const gate = await adminSensitive();
  if (gate.res) return gate.res;
  const admin = gate.user;
  const body = (await req.json().catch(() => ({}))) as { hours?: number };
  const hours = Math.floor(Number(body.hours));
  if (!Number.isFinite(hours) || hours < 1 || hours > MAX_HOURS) {
    return json({ error: `Thời hạn phải từ 1 đến ${MAX_HOURS} giờ.` }, 422);
  }
  const until = new Date(Date.now() + hours * 3600_000).toISOString();
  await mutateDb((db) => {
    const id = getSchool(admin.schoolId).id;
    db.settings[id] = { ...settingsOf(db, id), supportUntil: until, supportBy: admin.email, updatedAt: new Date().toISOString() };
    logAudit(db, admin, "support:grant", id, `${hours} giờ, đến ${until}`);
  }, { none: true });
  return json({ ok: true, until });
}

/** Thu hồi quyền hỗ trợ ngay. */
export async function DELETE() {
  const gate = await adminSensitive();
  if (gate.res) return gate.res;
  const admin = gate.user;
  await mutateDb((db) => {
    const id = getSchool(admin.schoolId).id;
    const next = { ...settingsOf(db, id) };
    delete next.supportUntil;
    delete next.supportBy;
    next.updatedAt = new Date().toISOString();
    db.settings[id] = next;
    logAudit(db, admin, "support:revoke", id);
  }, { none: true });
  return json({ ok: true });
}
