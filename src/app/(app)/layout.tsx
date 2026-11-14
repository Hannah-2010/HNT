import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { readDb } from "@/lib/db";
import { emptyProfile, profileTabCounts } from "@/lib/rules";
import { publicSchool } from "@/lib/schools";
import { requireApproved, schoolOf } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireApproved();
  const db = await readDb({ userId: user.id, notifications: true }); // chỉ dữ liệu của chính người này
  const unread = db.notifications.filter((n) => n.userId === user.id && !n.read).length;
  const profile = db.profiles[user.id] ?? emptyProfile(user.name, user.email, schoolOf(user).name);
  return (
    <AppShell
      user={{ name: user.name, email: user.email, role: user.role, support: Boolean(user.supportSchools?.length) }}
      school={publicSchool(schoolOf(user))}
      unread={unread}
      profileCounts={profileTabCounts(profile)}
    >
      {children}
    </AppShell>
  );
}
