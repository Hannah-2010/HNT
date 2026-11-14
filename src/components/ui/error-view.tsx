"use client";

import { useEffect, useState } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";

/**
 * Khung báo lỗi dùng chung cho error.tsx: lời nhắn tiếng Việt, nút thử lại, mã lỗi để báo cho quản trị viên.
 * Không hiện nội dung lỗi gốc (có thể chứa thông tin kỹ thuật/nhạy cảm) — chỉ hiện `digest`.
 */
export function ErrorView({ error, reset, compact }: { error: Error & { digest?: string }; reset: () => void; compact?: boolean }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // Bản production giấu nội dung lỗi gốc, nên hỏi /api/health để biết có phải mất kết nối cơ sở dữ liệu
  // (vd. Supabase gói miễn phí tạm dừng) — nguyên nhân hay gặp nhất, cần lời nhắn khác với lỗi thường.
  const [db, setDb] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/health", { cache: "no-store" })
      .then((r) => alive && setDb(!r.ok))
      .catch(() => alive && setDb(true));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <div className={`flex ${compact ? "min-h-[60vh]" : "min-h-screen bg-subtle px-6"} items-center justify-center`}>
      <div role="alert" className="w-full max-w-[560px] rounded-xl border border-line bg-bg p-10 text-center shadow-lg">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fff6e0] text-[#8a5a00]">
          <TriangleAlert size={24} />
        </span>
        <h1 className="mt-4 font-display text-[22px] font-semibold">Đã xảy ra lỗi khi tải trang</h1>
        <p className="mt-2 text-[15px] text-muted">
          {db
            ? "Hệ thống tạm thời không kết nối được với cơ sở dữ liệu. Vui lòng thử lại sau ít phút; nếu vẫn lỗi, hãy báo quản trị viên."
            : "Dữ liệu của bạn vẫn an toàn. Hãy thử tải lại; nếu lỗi lặp lại, gửi mã bên dưới cho quản trị viên."}
        </p>
        {error.digest && (
          <p className="mt-3 text-[12px] text-faint">
            Mã lỗi: <code className="rounded bg-subtle px-1.5 py-0.5">{error.digest}</code>
          </p>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-5 text-[14px] font-medium text-white hover:bg-accent-strong"
          >
            <RotateCcw size={15} /> Thử lại
          </button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- cố ý tải lại toàn trang để thoát khỏi trạng thái lỗi của ứng dụng */}
          <a href="/" className="inline-flex h-10 items-center rounded-md border border-line-strong bg-bg px-5 text-[14px] font-medium hover:bg-subtle">
            Về trang Tổng quan
          </a>
        </div>
      </div>
    </div>
  );
}
