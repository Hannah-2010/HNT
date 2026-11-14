import type { NextRequest } from "next/server";
import { logAudit, mutateDb } from "@/lib/db";
import { compactYear } from "@/lib/sjr";
import { adminSensitive, json } from "@/lib/session";

/**
 * Nén dữ liệu SJR của một năm sang bố cục một-hàng-mỗi-tạp-chí để tiết kiệm dung lượng (xem `compactYear`).
 * Gọi lặp với `after` = `next` của lần trước cho đến khi `next` = null. Chạy lại nhiều lần vẫn an toàn.
 */
export async function POST(req: NextRequest) {
  const gate = await adminSensitive(["admin", "developer"]);
  if (gate.res) return gate.res;
  const body = (await req.json().catch(() => null)) as { year?: number; after?: string; removedSoFar?: number } | null;
  const year = Number(body?.year);
  if (!body || !Number.isInteger(year) || year < 2000 || year > new Date().getFullYear() + 1) return json({ error: "Năm không hợp lệ" }, 400);
  try {
    const r = await compactYear(year, String(body.after ?? ""));
    if (r.next === null) {
      await mutateDb((db) => logAudit(db, gate.user, "sjr:compact", String(year), `đã xoá ${(body.removedSoFar ?? 0) + r.removed} hàng thừa`), { none: true });
    }
    return json(r);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Không nén được dữ liệu" }, 502);
  }
}
