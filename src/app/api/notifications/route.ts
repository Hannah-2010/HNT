import { mutateDb, readDb } from "@/lib/db";
import { apiUser, getUser, json, unauthorized } from "@/lib/session";

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const db = await readDb({ userId: user.id, notifications: true });
  return json({ items: db.notifications.filter((n) => n.userId === user.id) });
}

/** Đánh dấu đã đọc tất cả. */
export async function POST() {
  const user = await apiUser();
  if (!user) return unauthorized();
  await mutateDb((db) => {
    db.notifications.forEach((n) => {
      if (n.userId === user.id) n.read = true;
    });
  }, { userId: user.id, notifications: true });
  return json({ ok: true });
}
