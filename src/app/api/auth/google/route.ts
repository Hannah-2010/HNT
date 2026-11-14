import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { googleConfigured } from "@/lib/session";

export async function GET(req: NextRequest) {
  if (!googleConfigured()) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", req.url));
  }
  const state = crypto.randomUUID();
  (await cookies()).set("oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  // Trường đã chọn ở trang đăng nhập (dùng khi email không thuộc tên miền của trường nào).
  (await cookies()).set("oauth_school", req.nextUrl.searchParams.get("school") ?? "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  const redirectUri = new URL("/api/auth/callback", req.url).toString();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  // reauth=1: buộc nhập lại thông tin đăng nhập Google (dùng cho thao tác nhạy cảm của admin)
  const reauth = req.nextUrl.searchParams.get("reauth") === "1";
  url.searchParams.set("prompt", reauth ? "login" : "select_account");
  if (reauth) url.searchParams.set("max_age", "0");
  return NextResponse.redirect(url);
}
