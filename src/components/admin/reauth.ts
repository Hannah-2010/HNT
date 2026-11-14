"use client";

/** Hỏi đăng nhập lại (thao tác nhạy cảm cần phiên ≤ 1 giờ). Trả về true nếu người dùng đồng ý và đã chuyển trang. */
export function askReauth(message: string | undefined): boolean {
  if (!confirm(`${message}\n\nĐăng nhập lại ngay?`)) return false;
  // Điều hướng cả trang tới route API (OAuth), không phải trang Next.js.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/api/auth/google?reauth=1");
  return true;
}
