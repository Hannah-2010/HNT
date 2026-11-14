import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { backupDb, backupPdfs } from "@/lib/backup";
import { logAudit, mutateDb } from "@/lib/db";
import { driveConfigured } from "@/lib/drive";
import { json } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYSTEM = { id: "system", email: "he-thong@sao-luu" };

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Lịch sao lưu (vercel.json → Vercel Cron gọi GET kèm "Authorization: Bearer <CRON_SECRET>").
 *   ?part=db  : sao lưu dữ liệu (hàng tuần)      ?part=pdf : sao chép thêm file PDF mới (hàng ngày, tăng dần)
 * Kết quả (thành công/thất bại) được ghi vào nhật ký bảo mật để admin theo dõi.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret) return json({ error: "Chưa cấu hình CRON_SECRET." }, 503);
  if (!same(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return json({ error: "Không có quyền truy cập" }, 401);
  if (!driveConfigured()) return json({ error: "Chưa cấu hình Google Drive (GOOGLE_DRIVE_CLIENT_ID / _CLIENT_SECRET / _REFRESH_TOKEN)." }, 503);

  const part = req.nextUrl.searchParams.get("part") === "pdf" ? "pdf" : "db";
  try {
    if (part === "db") {
      const r = await backupDb();
      await mutateDb(
        (db) =>
          logAudit(
            db,
            SYSTEM,
            "backup:db",
            r.name,
            `${r.counts.users} tài khoản, ${r.counts.profiles} hồ sơ, ${Math.round(r.bytes / 1024)} KB${r.encrypted ? ", đã mã hoá" : ""}; giữ ${r.kept} bản${r.deleted ? `, xoá ${r.deleted} bản cũ` : ""}`,
          ),
        { none: true },
      );
      return json({ ok: true, part, ...r });
    }
    const r = await backupPdfs();
    // Chỉ ghi nhật ký khi có việc đáng ghi (tránh làm đầy nhật ký mỗi ngày với lần chạy "không có gì mới")
    if (r.uploaded > 0 || r.missing > 0 || r.remaining > 0) {
      await mutateDb(
        (db) => logAudit(db, SYSTEM, "backup:pdf", "", `tải lên ${r.uploaded} file (${Math.round(r.bytes / 1024)} KB); đã có ${r.alreadyOnDrive}; thiếu trong kho ${r.missing}; còn chờ ${r.remaining}`),
        { none: true },
      );
    }
    return json({ ok: true, part, ...r });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Lỗi không xác định";
    await mutateDb((db) => logAudit(db, SYSTEM, "backup:fail", part, msg.slice(0, 300)), { none: true }).catch(() => {});
    return json({ ok: false, part, error: msg }, 502);
  }
}
