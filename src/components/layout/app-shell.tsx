"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Bell,
  FileDown,
  FileUp,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useNavCounts } from "./nav-counts";
import { replaceUrl } from "@/components/ui/use-url-tab";
import { OVERVIEW_TABS, PROFILE_TABS, consoleLabelFor, consoleTabsFor, type NavTab } from "@/lib/nav-tabs";
import type { PublicSchool } from "@/lib/schools";

const nav = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/ho-so", label: "Hồ sơ khoa học", icon: UserRound },
  { href: "/nhap-cv", label: "Nhập từ CV", icon: FileUp },
  { href: "/xuat-cv", label: "Xuất LLKH", icon: FileDown },
  { href: "/thong-bao", label: "Thông báo", icon: Bell },
  { href: "/ho-tro", label: "Hỗ trợ", icon: LifeBuoy },
];

export function AppShell({
  user,
  school,
  unread,
  profileCounts,
  children,
}: {
  user: { name: string; email: string; role: "user" | "manager" | "admin" | "developer"; support?: boolean };
  school: Pick<PublicSchool, "name" | "shortName" | "abbr" | "address" | "website" | "logo">;
  unread: number;
  /** Số bản ghi từng thẻ của hồ sơ (giá trị ban đầu từ server; trình soạn hồ sơ cập nhật tiếp). */
  profileCounts: Record<string, number>;
  children: ReactNode;
}) {
  const path = usePathname();
  const params = useSearchParams();
  // Vùng nội dung tự cuộn (không phải cả trang) nên phải tự đưa về đầu khi sang trang khác.
  useEffect(() => {
    document.getElementById("app-scroll")?.scrollTo({ top: 0 });
  }, [path]);
  const counts = { ...profileCounts, ...useNavCounts() };
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  // Thẻ con hiện ra dưới mục đang mở (như cây thư mục); "/" chỉ có thẻ con với admin.
  const childrenOf = (href: string): NavTab[] =>
    href === "/" ? (user.role === "admin" || user.role === "manager" ? OVERVIEW_TABS : []) : href === "/ho-so" ? PROFILE_TABS : href === "/admin" ? consoleTabsFor(user.role, user.support) : [];
  const subItems = (href: string) => {
    const tabs = childrenOf(href);
    if (!active(href) || tabs.length === 0) return null;
    const raw = params.get("tab");
    const current = tabs.some((t) => t.id === raw) ? raw : tabs[0].id;
    return (
      <div className="ml-[19px] mt-0.5 mb-1 flex flex-col gap-0.5 border-l border-sidebar-line pl-2">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={`${href}?tab=${t.id}`}
            prefetch={false}
            // Thẻ con cùng một trang: đổi ngay ở trình duyệt, không gọi máy chủ (xem replaceUrl). Giữ <Link> để mở tab mới/chuột giữa vẫn đúng.
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              replaceUrl(`${href}?tab=${t.id}`);
            }}
            className={`flex items-center rounded-md px-3 py-1.5 text-[13px] transition-colors ${
              current === t.id ? "bg-white/80 font-medium text-accent-strong" : "text-muted hover:bg-white/70 hover:text-accent-strong"
            }`}
          >
            <span className="flex-1">{t.label}</span>
            {href === "/ho-so" && t.id in counts && <span className="text-faint">{counts[t.id]}</span>}
          </Link>
        ))}
      </div>
    );
  };

  const item = (href: string, label: string, Icon: typeof Bell, badge = 0) => (
    <div key={href}>
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-md border-l-[3px] px-3 py-2 text-[14px] transition-colors ${
        active(href)
          ? "border-accent bg-white font-medium text-accent-strong shadow-[0_1px_3px_rgba(11,90,168,0.14)]"
          : "border-transparent text-muted hover:bg-white/70 hover:text-accent-strong"
      }`}
    >
      <Icon size={16} className={active(href) ? "text-accent" : ""} />
      <span className="flex-1">{label}</span>
      {badge > 0 && (
        <span className="rounded-full bg-brand-red px-1.5 text-[11px] font-semibold text-white">{badge}</span>
      )}
    </Link>
    {subItems(href)}
    </div>
  );

  return (
    <div id="top" className="flex h-screen min-w-[1100px] overflow-hidden">
      <aside className="relative z-10 flex h-screen w-[272px] shrink-0 flex-col overflow-y-auto border-r border-sidebar-line bg-gradient-to-b from-sidebar to-sidebar-deep px-4 py-6">
        <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-accent via-brand-red to-brand-orange" />
        <Link href="/" className="flex items-center gap-3 border-b border-sidebar-line px-1 pb-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo của từng trường có tỉ lệ khác nhau */}
          <img src={school.logo} alt={`Logo ${school.name}`} className="h-[57px] w-auto max-w-[64px] shrink-0 object-contain" />
          <span className="leading-tight">
            <span className="block font-display text-[15px] font-semibold text-accent-strong">{school.shortName}</span>
            <span className="mt-1 block text-[12px] font-medium text-muted">
              {school.abbr} · LLKH
            </span>
          </span>
        </Link>

        <nav className="mt-5 flex flex-col gap-1" aria-label="Điều hướng chính">
          {/* Nhà phát triển không có hồ sơ giảng viên: chỉ thấy mục Hệ thống và Hỗ trợ. */}
          {(user.role === "developer" ? nav.filter((n) => n.href === "/ho-tro") : nav).map((n) => item(n.href, n.label, n.icon, n.href === "/thong-bao" ? unread : 0))}
          {user.role !== "user" && (
            <>
              <p className="mt-5 mb-1 px-3 text-[12px] font-semibold text-muted">
                Quản trị
              </p>
              {item("/admin", consoleLabelFor(user.role), ShieldCheck)}
            </>
          )}
        </nav>

        <div className="mt-auto border-t border-sidebar-line pt-4">
          <div className="mb-3 px-1">
            <p className="truncate text-[14px] font-medium text-fg">{user.name}</p>
            <p className="truncate text-[12px] text-muted">{user.email}</p>
          </div>
          <form action="/api/auth/logout" method="post">
            <button className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[14px] text-muted hover:bg-white/70 hover:text-accent-strong">
              <LogOut size={15} /> Đăng xuất
            </button>
          </form>
          <p className="mt-3 px-1 text-[11px] leading-relaxed text-muted">
            {school.address} · {school.website}
          </p>
        </div>
      </aside>

      {/* Logo chìm: cố định ở góc dưới phải vùng nội dung, rất mờ, không chặn thao tác */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={school.logo}
        alt=""
        aria-hidden
        className="pointer-events-none fixed right-[-30px] bottom-[-40px] z-0 w-[460px] select-none opacity-[0.06]"
      />
      {/* Hai vùng cuộn độc lập: thanh bên (trái) và nội dung (phải). */}
      <div id="app-scroll" className="relative z-10 h-screen min-w-0 flex-1 overflow-y-auto">
        <main className="mx-auto w-full max-w-[1180px] px-10 pt-12 pb-24">{children}</main>
      </div>
    </div>
  );
}
