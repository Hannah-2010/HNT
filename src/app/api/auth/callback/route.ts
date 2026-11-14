import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createSession, upsertUser } from "@/lib/session";

export async function GET(req: NextRequest) {
  const fail = (code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, req.url));
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const jar = await cookies();
  const saved = jar.get("oauth_state")?.value;
  jar.delete("oauth_state");
  const schoolHint = jar.get("oauth_school")?.value;
  jar.delete("oauth_school");
  if (!code || !state || state !== saved) return fail("invalid_state");

  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return fail("google_not_configured");

  // Lỗi mạng/JSON khi gọi Google không được làm sập trang: quay về trang đăng nhập với mã lỗi rõ ràng
  let access_token = "";
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: new URL("/api/auth/callback", req.url).toString(),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return fail("token_exchange");
    access_token = String(((await tokenRes.json()) as { access_token?: string }).access_token ?? "");
  } catch {
    return fail("token_exchange");
  }
  if (!access_token) return fail("token_exchange");

  let info: { email?: string; email_verified?: boolean; name?: string; picture?: string };
  try {
    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (!infoRes.ok) return fail("userinfo");
    info = (await infoRes.json()) as typeof info;
  } catch {
    return fail("userinfo");
  }
  if (typeof info.email !== "string" || !info.email.includes("@") || info.email_verified === false) return fail("email_unverified");

  const user = await upsertUser({ email: info.email, name: info.name ?? info.email, picture: info.picture, schoolHint });
  await createSession(user.id, user.role);
  return NextResponse.redirect(new URL(user.status === "approved" ? "/" : "/pending", req.url));
}
