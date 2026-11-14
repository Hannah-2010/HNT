"use client";

import { useSyncExternalStore } from "react";

type Counts = Record<string, number> | null;

/** Số lượng theo thẻ của hồ sơ đang mở: trình soạn hồ sơ cập nhật, sidebar đọc (không cần tải lại trang). */
let current: Counts = null;
const listeners = new Set<() => void>();

export function setNavCounts(next: Counts) {
  const same =
    current === next ||
    (current && next && Object.keys(next).length === Object.keys(current).length && Object.keys(next).every((k) => current![k] === next[k]));
  if (same) return;
  current = next;
  listeners.forEach((l) => l());
}

export function useNavCounts(): Counts {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
}
