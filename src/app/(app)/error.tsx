"use client";

import { ErrorView } from "@/components/ui/error-view";

/** Lỗi bên trong khung ứng dụng: thanh bên vẫn còn, chỉ vùng nội dung báo lỗi. */
export default function AppError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView {...props} compact />;
}
