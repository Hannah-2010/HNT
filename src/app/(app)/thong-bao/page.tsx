import { PageHeader, Section } from "@/components/ui/primitives";
import { MarkRead } from "@/components/profile/mark-read";
import { readDb } from "@/lib/db";
import { requireApproved } from "@/lib/session";

export default async function NotificationsPage() {
  const user = await requireApproved();
  const db = await readDb({ userId: user.id, notifications: true });
  const items = db.notifications.filter((n) => n.userId === user.id);
  const unread = items.some((n) => !n.read);

  return (
    <div>
      <PageHeader
        title="Thông báo của bạn"
        action={unread ? <MarkRead /> : undefined}
      />
      <Section>
        {items.length === 0 ? (
          <p className="rounded-lg border border-line px-4 py-16 text-center text-[14px] text-muted">Chưa có thông báo nào.</p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {items.map((n) => (
              <li key={n.id} className={`flex gap-4 px-5 py-4 ${n.read ? "" : "bg-inverse/60"}`}>
                <span className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? "bg-line-strong" : "bg-accent"}`} />
                <div className="flex-1">
                  <p className="text-[15px] font-medium">{n.title}</p>
                  <p className="mt-1 text-[14px] text-muted">{n.body}</p>
                </div>
                <time className="shrink-0 text-[12px] text-faint">
                  {new Date(n.createdAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
