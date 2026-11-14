"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";

export function MarkRead() {
  const router = useRouter();
  return (
    <Button
      onClick={async () => {
        await fetch("/api/notifications", { method: "POST" });
        router.refresh();
      }}
    >
      Đánh dấu đã đọc
    </Button>
  );
}
