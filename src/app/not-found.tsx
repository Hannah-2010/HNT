import Link from "next/link";

/** Trang 404 tiếng Việt, cùng ngôn ngữ thiết kế với trang đăng nhập/tài khoản bị khoá. */
export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-subtle px-6">
      <div className="w-full max-w-[520px] rounded-xl bg-bg p-10 text-center shadow-lg">
        <p className="font-display text-[56px] font-semibold leading-none text-accent">404</p>
        <h1 className="mt-4 font-display text-[22px] font-semibold">Không tìm thấy trang</h1>
        <p className="mt-2 text-[15px] text-muted">Địa chỉ bạn mở không tồn tại hoặc đã được chuyển đi.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="inline-flex h-10 items-center rounded-md bg-accent px-5 text-[14px] font-medium text-white hover:bg-accent-strong">
            Về trang Tổng quan
          </Link>
          <Link href="/ho-so" className="inline-flex h-10 items-center rounded-md border border-line-strong bg-bg px-5 text-[14px] font-medium hover:bg-subtle">
            Hồ sơ khoa học
          </Link>
        </div>
      </div>
    </div>
  );
}
