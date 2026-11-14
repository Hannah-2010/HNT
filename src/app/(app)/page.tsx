import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { AdminOverview } from "@/components/admin/admin-overview";
import { OnlineLinks } from "@/components/profile/online-links";
import { Badge, PageHeader, Section } from "@/components/ui/primitives";
import { readDb } from "@/lib/db";
import { emptyProfile } from "@/lib/rules";
import { canManageUsers } from "@/lib/access";
import { effectiveSchool } from "@/lib/school-config";
import { requireApproved, schoolOf } from "@/lib/session";

export default async function Dashboard() {
  const user = await requireApproved();

  // Nhà phát triển không có hồ sơ giảng viên: về trang Hệ thống.
  if (user.role === "developer") redirect("/admin?tab=system");

  // Admin trường / quản lý đơn vị: tổng quan trong phạm vi của mình (biểu đồ + danh sách công bố chi tiết)
  if (canManageUsers(user)) {
    const unit = user.role === "manager" && user.scope ? [user.scope.department, user.scope.faculty].filter(Boolean).join(" · ") : "";
    return (
      <div>
        <PageHeader
          title={unit ? `Thống kê nghiên cứu khoa học: ${unit}` : "Thống kê nghiên cứu khoa học"}
          action={
            <Link href="/admin" className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-[14px] font-medium text-white hover:opacity-90">
              {user.role === "manager" ? "Giảng viên trong đơn vị" : "Quản lý người dùng"} <ArrowRight size={15} />
            </Link>
          }
        />
        <div className="mt-6">
          <AdminOverview faculties={effectiveSchool(await readDb({ none: true }), user.schoolId).faculties} />
        </div>
      </div>
    );
  }

  const db = await readDb({ userId: user.id, notifications: true });
  const p = db.profiles[user.id] ?? emptyProfile(user.name, user.email, schoolOf(user).name);
  const b = p.basic;

  const checks: { label: string; done: boolean; tab: string }[] = [
    { label: "Thông tin cá nhân & liên hệ", done: !!(b.fullName && b.birthDate && b.birthPlace && b.phoneMobile), tab: "basic" },
    { label: "Đơn vị công tác (Khoa, Bộ môn)", done: !!(b.faculty && b.department), tab: "basic" },
    { label: "Quá trình đào tạo", done: p.degrees.length > 0, tab: "education" },
    { label: "Quá trình công tác", done: p.work.length > 0, tab: "work" },
    { label: "Đề tài tham gia", done: p.projects.length > 0, tab: "projects" },
    { label: "Công bố khoa học", done: p.publications.length > 0, tab: "publications" },
    { label: "Thông tin bổ sung (nhu cầu, môn dạy)", done: p.subjects.length > 0 || p.extra.visiting || p.extra.research || p.extra.consulting, tab: "extra" },
  ];
  const pct = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);
  const notes = db.notifications.filter((n) => n.userId === user.id).slice(0, 3);

  const stats = [
    { label: "Đề tài", value: p.projects.length },
    { label: "Công bố", value: p.publications.length },
    { label: "Giải thưởng", value: p.awards.length },
    { label: "Ngoại ngữ", value: p.languages.length },
  ];

  return (
    <div>
      <PageHeader
        title={`Xin chào, ${b.fullName || user.name}`}
        action={
          <Link href="/xuat-cv" className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-[14px] font-medium text-white hover:opacity-90">
            Xuất LLKH <ArrowRight size={15} />
          </Link>
        }
      />

      <Section>
        <dl className="grid grid-cols-4 gap-px overflow-hidden rounded-lg border border-line bg-line">
          {stats.map((s) => (
            <div key={s.label} className="bg-bg px-6 py-5">
              <dt className="text-[13px] text-muted">{s.label}</dt>
              <dd className="mt-1 font-display text-[34px] font-semibold leading-none">{s.value}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className="grid grid-cols-[1.4fr_1fr] gap-8">
        <Section eyebrow="Mức độ hoàn thiện" title={`Hồ sơ đã hoàn thiện ${pct}%`}>
          <div className="mb-5 h-2 overflow-hidden rounded-full bg-subtle">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
          </div>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {checks.map((c) => (
              <li key={c.label}>
                <Link href={`/ho-so?tab=${c.tab}`} className="flex items-center gap-3 px-4 py-3 text-[14px] hover:bg-subtle">
                  {c.done ? <CheckCircle2 size={17} className="text-success" /> : <Circle size={17} className="text-faint" />}
                  <span className={c.done ? "text-muted" : ""}>{c.label}</span>
                  {!c.done && <span className="ml-auto text-[12px] text-accent">Cập nhật →</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <div>
          <Section eyebrow="Thông báo" title="Mới nhất" delay={100}>
            {notes.length === 0 ? (
              <p className="rounded-lg border border-line px-4 py-8 text-center text-[14px] text-muted">Chưa có thông báo.</p>
            ) : (
              <ul className="space-y-3">
                {notes.map((n) => (
                  <li key={n.id} className="rounded-lg border border-line px-4 py-3">
                    <p className="text-[14px] font-medium">{n.title}</p>
                    <p className="mt-1 line-clamp-2 text-[13px] text-muted">{n.body}</p>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/thong-bao" className="mt-3 inline-block text-[13px] text-accent hover:underline">
              Xem tất cả
            </Link>
          </Section>
          <Section eyebrow="Hồ sơ trực tuyến" title="Liên kết của bạn" delay={120}>
            <OnlineLinks online={p.online} empty="Chưa có liên kết. Thêm ORCID, Google Scholar, LinkedIn… để người khác tìm thấy bạn." />
            <Link href="/ho-so?tab=online" className="mt-3 inline-block text-[13px] text-accent hover:underline">
              {p.online && (p.online.orcid || p.online.scholar || p.online.linkedin || p.online.website) ? "Cập nhật liên kết" : "Thêm liên kết"}
            </Link>
          </Section>
          <Section eyebrow="Lối tắt" title="Bắt đầu nhanh" delay={150}>
            <div className="flex flex-col gap-2 text-[14px]">
              <Link href="/nhap-cv" className="flex items-center justify-between rounded-lg border border-line px-4 py-3 hover:bg-subtle">
                Tải CV cũ để AI tự điền <Badge tone="accent">AI</Badge>
              </Link>
              <Link href="/ho-so" className="flex items-center justify-between rounded-lg border border-line px-4 py-3 hover:bg-subtle">
                Chỉnh sửa hồ sơ <ArrowRight size={15} />
              </Link>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
