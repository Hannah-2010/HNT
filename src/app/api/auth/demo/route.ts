import { NextResponse, type NextRequest } from "next/server";
import { adminEmails, createSession, developerEmails, demoAllowed, upsertUser } from "@/lib/session";

/**
 * Đăng nhập thử khi chưa cấu hình Google. Tự tắt trong production trừ khi ALLOW_DEMO_LOGIN=1.
 * Email admin KHÔNG được vào bằng đăng nhập thử ở production (trừ khi bật ALLOW_DEMO_ADMIN=1 để kiểm thử).
 */
export async function POST(req: NextRequest) {
  if (!demoAllowed()) return NextResponse.json({ error: "Đăng nhập thử đang tắt" }, { status: 403 });
  const form = await req.formData();
  const email = String(form.get("email") ?? "").trim();
  const name = String(form.get("name") ?? "").trim() || email.split("@")[0];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.redirect(new URL("/login?error=invalid_email", req.url), 303);
  }
  const blockAdmin =
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_DEMO_ADMIN !== "1" &&
    (adminEmails().includes(email.toLowerCase()) || developerEmails().includes(email.toLowerCase()));
  if (blockAdmin) {
    return NextResponse.redirect(new URL("/login?error=demo_admin_blocked", req.url), 303);
  }
  const user = await upsertUser({ email, name, schoolHint: String(form.get("school") ?? "") });
  await createSession(user.id, user.role);
  return NextResponse.redirect(new URL(user.status === "approved" ? "/" : "/pending", req.url), 303);
}
