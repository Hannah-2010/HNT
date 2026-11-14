"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { NavTab } from "@/lib/nav-tabs";

/**
 * Đổi địa chỉ (vd. `?tab=`) mà KHÔNG gọi máy chủ. `router.replace` bị Next.js coi là điều hướng nên dựng lại cả trang ở máy chủ
 * (đọc CSDL hai lần) — chuyển thẻ khựng 0,3–1 giây dù dữ liệu không đổi. `history.replaceState` được Next.js đồng bộ vào
 * `useSearchParams`/`usePathname` nên giao diện vẫn đổi ngay, chỉ không tốn yêu cầu nào.
 */
export function replaceUrl(url: string) {
  window.history.replaceState(null, "", url); // state = null theo tài liệu Next.js (truyền lại state cũ làm Next bỏ qua việc đồng bộ)
}

/** Tab hiện tại lấy từ `?tab=` (để sidebar và thanh tab dùng chung một nguồn). */
export function useUrlTab<T extends string>(tabs: NavTab[]): [T, (id: T) => void] {
  const params = useSearchParams();
  const path = usePathname();
  const raw = params.get("tab");
  const tab = (tabs.some((t) => t.id === raw) ? raw : tabs[0].id) as T;
  return [tab, (id) => replaceUrl(`${path}?tab=${id}`)];
}
