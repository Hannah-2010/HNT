import { pingDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Kiểm tra hệ thống còn sống và kết nối được cơ sở dữ liệu. Công khai, không trả dữ liệu nào.
 * Đặt lịch gọi định kỳ (vd. cron-job.org, mỗi 1–2 ngày) để Supabase gói Free không tự tạm dừng.
 */
export async function GET() {
  try {
    const db = await pingDb();
    return Response.json({ ok: true, db, at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Không lộ chi tiết lỗi ra ngoài
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
