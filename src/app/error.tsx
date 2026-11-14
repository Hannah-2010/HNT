"use client";

import { ErrorView } from "@/components/ui/error-view";

/** Lỗi ở các trang ngoài khung ứng dụng (đăng nhập, tài khoản bị khoá…). */
export default function RootError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView {...props} />;
}
