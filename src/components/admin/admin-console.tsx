"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Eye, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Badge, Button, Modal, Reveal, SelectInput, TextInput, Toast, useToast } from "@/components/ui/primitives";
import { useUrlTab } from "@/components/ui/use-url-tab";
import { consoleTabsFor } from "@/lib/nav-tabs";
import { askReauth } from "./reauth";
import { SchoolSettingsTab } from "./school-settings";
import { SjrTab } from "./sjr-tab";
import { PdfPreview } from "@/components/profile/export-panel";
import { OnlineLinks } from "@/components/profile/online-links";
import type { Profile, Role, Scope, Status, User } from "@/lib/types";

interface Row {
  id: string;
  name: string;
  email: string;
  role: Role;
  scope?: Scope;
  status: Status;
  faculty: string;
  department: string;
  highest: string;
  highestSince: string;
  pubCount: number;
  needs: string[];
  directions: string[];
  hit?: string;
  self?: boolean;
  envAdmin?: boolean;
}

const STATUS: Record<Status, { label: string; tone: "warning" | "success" | "danger" | "neutral" }> = {
  pending: { label: "Chờ (cũ)", tone: "warning" },
  approved: { label: "Hoạt động", tone: "success" },
  rejected: { label: "Từ chối", tone: "danger" },
  locked: { label: "Đã khoá", tone: "neutral" },
};

export function AdminConsole({ role, support = false, faculties }: { role: Role; support?: boolean; faculties: string[] }) {
  const [tab] = useUrlTab<"users" | "report" | "match" | "sjr" | "audit" | "system" | "school">(consoleTabsFor(role, support));
  const { toast, flash } = useToast();

  return (
    <div>
      <Reveal key={tab} fast>
        {tab === "users" && <UsersTab flash={flash} faculties={faculties} isAdmin={role === "admin"} />}
        {tab === "report" && <ReportTab />}
        {tab === "match" && <MatchTab flash={flash} />}
        {tab === "sjr" && <SjrTab flash={flash} canAssign={role === "admin"} />}
        {tab === "audit" && <AuditTab />}
        {tab === "system" && <SystemTab />}
        {tab === "school" && <SchoolSettingsTab flash={flash} />}
      </Reveal>
      <Toast message={toast.msg} tone={toast.tone} />
    </div>
  );
}

function UsersTab({ flash, faculties, isAdmin }: { flash: (m: string, t?: "success" | "danger") => void; faculties: string[]; isAdmin: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [faculty, setFaculty] = useState("");
  const [role, setRole] = useState("");
  const [need, setNeed] = useState("");
  const [view, setView] = useState<{ user: User; profile: Profile } | null>(null);
  const [preview, setPreview] = useState<{ user: User; profile: Profile } | null>(null);
  const [roleFor, setRoleFor] = useState<Row | null>(null);

  const qs = useCallback(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (status) p.set("status", status);
    if (faculty) p.set("faculty", faculty);
    if (role) p.set("role", role);
    if (need) p.set("need", need);
    return p;
  }, [q, status, faculty, role, need]);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/admin/users?${qs()}`);
        if (r.ok) setRows(((await r.json()) as { rows: Row[] }).rows);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [qs]);

  async function setUserStatus(id: string, st: Status) {
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: st }),
    });
    if (!r.ok) {
      const d = (await r.json()) as { error?: string; reauth?: boolean };
      if (d.reauth && askReauth(d.error)) return;
      return flash(d.error ?? "Không cập nhật được", "danger");
    }
    setRows((rs) => rs.map((x) => (x.id === id ? { ...x, status: st } : x)));
    flash(`Đã chuyển sang “${STATUS[st].label}”`);
  }

  async function open(id: string, as: "view" | "preview" = "view") {
    const r = await fetch(`/api/admin/profile?id=${id}`);
    if (!r.ok) return flash("Không mở được hồ sơ", "danger");
    const d = await r.json();
    if (as === "preview") setPreview(d);
    else setView(d);
  }

  const csvParams = qs();
  csvParams.set("format", "csv");
  const counts = { all: rows.length, locked: rows.filter((r) => r.status === "locked").length };

  return (
    <div>
      <div className="grid grid-cols-[1.6fr_1fr_1.3fr_1fr_1.1fr] gap-3">
        <div className="relative">
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Tìm kiếm"
            placeholder="Tìm tên giảng viên, tên bài báo, từ khoá đề tài…"
            className="h-10 w-full rounded-md border border-line-strong bg-bg pr-3 pl-9 text-[14px]"
          />
        </div>
        <SelectInput value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Mọi trạng thái" options={(Object.keys(STATUS) as Status[]).map((s) => ({ value: s, label: STATUS[s].label }))} />
        <SelectInput value={faculty} onChange={(e) => setFaculty(e.target.value)} placeholder="Mọi khoa" options={faculties} />
        <SelectInput value={role} onChange={(e) => setRole(e.target.value)} placeholder="Mọi vai trò" options={[{ value: "user", label: "Giảng viên" }, { value: "manager", label: "Quản lý đơn vị" }, { value: "admin", label: "Admin" }]} />
        <SelectInput
          value={need}
          onChange={(e) => setNeed(e.target.value)}
          placeholder="Mọi nhu cầu"
          options={[
            { value: "visiting", label: "Thỉnh giảng" },
            { value: "consulting", label: "Tư vấn doanh nghiệp" },
            { value: "research", label: "Nghiên cứu" },
          ]}
        />
      </div>

      <div className="mt-4 flex items-center justify-between">
        <p className="text-[13px] text-muted">
          {loading ? "Đang tải…" : `${counts.all} hồ sơ`}
          {counts.locked > 0 && !status && ` · ${counts.locked} đã khoá`}
        </p>
        <a
          href={`/api/admin/users?${csvParams}`}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong px-3 text-[13px] font-medium hover:bg-subtle"
          title="Chỉ gồm thông tin căn bản, không có thông tin liên lạc"
        >
          <Download size={14} /> Xuất danh sách (CSV, không liên lạc)
        </a>
      </div>

      <div className="mt-3 overflow-clip rounded-lg border border-line">
        <table className="w-full min-w-[960px] border-collapse text-left text-[14px]">
          <thead className="sticky top-0 z-[1] bg-subtle shadow-[0_1px_0_var(--color-line)]">
            <tr>
              {["Giảng viên", "Khoa / Bộ môn", "Học vị cao nhất", "Nhu cầu", "Công bố", "Trạng thái", ""].map((h) => (
                <th key={h} className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && !loading && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-muted">
                  Không có hồ sơ phù hợp.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line align-top last:border-0 hover:bg-subtle/60">
                <td className="px-4 py-3.5">
                  <button onClick={() => open(r.id)} className="text-left font-medium text-accent hover:underline">
                    {r.name}
                  </button>
                  <p className="text-[12px] text-faint">{r.email}</p>
                  {r.hit && <p className="mt-1 text-[12px] text-muted">↳ {r.hit}</p>}
                </td>
                <td className="px-4 py-3.5">
                  {r.faculty || "—"}
                  {r.department && <p className="text-[12px] text-faint">{r.department}</p>}
                </td>
                <td className="px-4 py-3.5">
                  {r.highest}
                  {r.highestSince && <p className="text-[12px] text-faint">từ {r.highestSince}</p>}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap gap-1">
                    {r.needs.length ? r.needs.map((n) => <Badge key={n} tone="accent">{n}</Badge>) : "—"}
                  </div>
                </td>
                <td className="px-4 py-3.5">{r.pubCount}</td>
                <td className="px-4 py-3.5">
                  <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                  {r.role === "admin" && <p className="mt-1 text-[12px] text-faint">Admin</p>}
                  {r.role === "manager" && <p className="mt-1 text-[12px] text-faint">Quản lý: {[r.scope?.department, r.scope?.faculty].filter(Boolean).join(" · ")}</p>}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {isAdmin && r.role !== "admin" && r.status !== "approved" && (
                      <Button variant="primary" className="h-8 px-2.5" onClick={() => setUserStatus(r.id, "approved")}>
                        Mở khoá
                      </Button>
                    )}
                    {isAdmin && r.role !== "admin" && r.status === "approved" && (
                      <Button variant="danger" className="h-8 px-2.5" onClick={() => setUserStatus(r.id, "locked")}>
                        Khoá
                      </Button>
                    )}
                    {isAdmin && r.status === "approved" && (
                      <Button className="h-8 px-2.5" title="Phân quyền" aria-label={`Phân quyền của ${r.name}`} onClick={() => setRoleFor(r)}>
                        <ShieldCheck size={14} />
                      </Button>
                    )}
                    <Button className="h-8 px-2.5" title="Xem trước CV" aria-label={`Xem trước CV của ${r.name}`} onClick={() => open(r.id, "preview")}>
                      <Eye size={14} />
                    </Button>
                    <a
                      href={`/api/export?userId=${r.id}&format=pdf&books=1&awards=1`}
                      className="inline-flex h-8 items-center rounded-md border border-line-strong px-2.5 text-[13px] font-medium hover:bg-subtle"
                      title="Tải LLKH (PDF)"
                      aria-label={`Tải PDF của ${r.name}`}
                    >
                      <Download size={14} />
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {view && <ProfileView data={view} onClose={() => setView(null)} onPreview={() => { setPreview(view); setView(null); }} />}
      {preview && <CvPreviewModal data={preview} onClose={() => setPreview(null)} />}
      {roleFor && (
        <RoleModal
          row={roleFor}
          faculties={faculties}
          rows={rows}
          onClose={() => setRoleFor(null)}
          onDone={(msg) => {
            flash(msg);
            setRoleFor(null);
            setQ((x) => x + " "); // làm mới danh sách
            setTimeout(() => setQ((x) => x.trim()), 50);
          }}
          onError={(msg, reauth) => {
            if (!(reauth && askReauth(msg))) flash(msg, "danger");
          }}
        />
      )}
    </div>
  );
}

/** Xem trực tiếp CV của giảng viên (không tải về); có nút tải PDF/Word. */
function CvPreviewModal({ data, onClose }: { data: { user: User; profile: Profile }; onClose: () => void }) {
  const [books, setBooks] = useState(true);
  const [awards, setAwards] = useState(true);
  const id = data.user.id;
  const qs = `userId=${id}&books=${books ? 1 : 0}&awards=${awards ? 1 : 0}`;
  return (
    <Modal
      open
      wide
      title={`Xem trước CV: ${data.profile.basic.fullName || data.user.name}`}
      onClose={onClose}
      footer={
        <>
          <label className="mr-auto flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={books} onChange={(e) => setBooks(e.target.checked)} className="accent-[var(--accent)]" /> Giáo trình/sách
          </label>
          <label className="mr-3 flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={awards} onChange={(e) => setAwards(e.target.checked)} className="accent-[var(--accent)]" /> Giải thưởng
          </label>
          <Button onClick={onClose}>Đóng</Button>
          <a
            href={`/api/export?${qs}&format=pdf`}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-3.5 text-[13px] font-medium text-white"
          >
            <Download size={14} /> Tải PDF
          </a>
        </>
      }
    >
      <PdfPreview qs={qs} className="h-[70vh]" />
    </Modal>
  );
}

/** Phân quyền: admin trường / quản lý đơn vị (khoa, bộ môn) / giảng viên — bắt buộc gõ lại email để xác nhận. */
function RoleModal({
  row,
  faculties,
  rows,
  onClose,
  onDone,
  onError,
}: {
  row: Row;
  faculties: string[];
  rows: Row[];
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string, reauth?: boolean) => void;
}) {
  const isAdmin = row.role === "admin";
  const isManager = row.role === "manager";
  const [action, setAction] = useState<"grant" | "manager" | "revoke" | "transfer">(isAdmin ? "revoke" : "manager");
  const [faculty, setFaculty] = useState(row.scope?.faculty ?? row.faculty ?? "");
  const [department, setDepartment] = useState(row.scope?.department ?? "");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = email.trim().toLowerCase() === row.email.toLowerCase() && (action !== "manager" || Boolean(faculty));
  // Gợi ý bộ môn từ dữ liệu hiện có của khoa đã chọn (tránh gõ tự do, để phạm vi khớp chính xác)
  const departments = [...new Set(rows.filter((r) => r.faculty === faculty && r.department.trim()).map((r) => r.department.trim()))].sort();

  const options: { id: typeof action; title: string; desc: string; show: boolean }[] = [
    {
      id: "manager",
      title: isManager ? "Đổi phạm vi quản lý đơn vị" : "Đặt làm quản lý đơn vị (trưởng khoa/bộ môn)",
      desc: "Chỉ xem giảng viên, công bố và thống kê trong đơn vị đã chọn. Không xem được thông tin cá nhân (ngày sinh, CCCD, điện thoại, địa chỉ).",
      show: !isAdmin,
    },
    { id: "grant", title: "Cấp quyền admin trường", desc: "Xem được toàn bộ giảng viên của trường (kể cả thông tin cá nhân, mỗi lần xem được ghi nhật ký). Bạn vẫn giữ quyền admin.", show: !isAdmin },
    { id: "transfer", title: "Chuyển quyền admin cho người này", desc: "Người này thành admin và bạn sẽ mất quyền admin ngay sau khi xác nhận.", show: !row.self },
    { id: "revoke", title: isAdmin ? "Gỡ quyền admin" : "Gỡ quyền quản lý đơn vị", desc: "Người này trở lại vai trò giảng viên.", show: (isAdmin && !row.self && !row.envAdmin) || isManager },
  ];

  async function submit() {
    setBusy(true);
    try {
      const body =
        action === "transfer"
          ? { transfer: true }
          : action === "manager"
            ? { role: "manager", scope: { faculty, ...(department ? { department } : {}) } }
            : { role: action === "grant" ? "admin" : "user" };
      const r = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, confirmEmail: email, ...body }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean };
      if (!r.ok) return onError(d.error ?? "Không thực hiện được", d.reauth);
      onDone(action === "transfer" ? "Đã chuyển quyền admin. Bạn sẽ không còn quyền admin sau khi tải lại trang." : "Đã cập nhật quyền");
      // Tải lại cả trang để phiên lấy vai trò mới.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      if (action === "transfer") setTimeout(() => window.location.assign("/"), 1500);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={`Phân quyền: ${row.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" disabled={!ok || busy} onClick={submit}>
            {busy ? "Đang xử lý…" : "Xác nhận thay đổi"}
          </Button>
        </>
      }
    >
      <p className="text-[14px] text-muted">
        Thao tác này được ghi vào nhật ký bảo mật và người nhận sẽ nhận thông báo. Nên có ít nhất 2 admin trong trường để không bị khoá ngoài hệ thống.
      </p>
      <div className="mt-4 space-y-2">
        {options
          .filter((o) => o.show)
          .map((o) => (
            <label
              key={o.id}
              className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${action === o.id ? "border-accent bg-inverse/60" : "border-line"}`}
            >
              <input type="radio" name="role-action" checked={action === o.id} onChange={() => setAction(o.id)} className="mt-1 accent-[var(--accent)]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium">{o.title}</span>
                <span className="block text-[13px] text-muted">{o.desc}</span>
                {o.id === "manager" && action === "manager" && (
                  <span className="mt-3 grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-[12px] text-muted">Khoa</span>
                      <SelectInput
                        value={faculty}
                        onChange={(e) => {
                          setFaculty(e.target.value);
                          setDepartment("");
                        }}
                        options={faculties}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[12px] text-muted">Bộ môn (bỏ trống = cả khoa)</span>
                      <SelectInput value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="— Cả khoa —" options={departments} />
                    </label>
                  </span>
                )}
              </span>
            </label>
          ))}
        {row.envAdmin && isAdmin && (
          <p className="text-[12px] text-faint">Tài khoản này nằm trong ADMIN_EMAILS (cấu hình hệ thống) nên không thể gỡ quyền từ giao diện.</p>
        )}
      </div>
      <label className="mt-5 block">
        <span className="mb-1 block text-[13px] text-muted">
          Để xác nhận, nhập lại email: <b className="text-fg">{row.email}</b>
        </span>
        <TextInput value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@…" autoComplete="off" />
      </label>
    </Modal>
  );
}

/** Số liệu hệ thống cho nhà phát triển: chỉ số lượng theo trường, không có dữ liệu giảng viên. */
function SystemTab() {
  const [data, setData] = useState<{ schools: { id: string; name: string; users: number; admins: number; managers: number; locked: number; profiles: number; publications: number }[]; storage: string } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/system")
      .then((r) => r.json())
      .then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, []);
  const th = "border-b border-line px-4 py-3 text-[13px] font-semibold text-muted";
  return (
    <div>
      <p className="mb-3 text-[14px] text-muted">
        Vai trò nhà phát triển chỉ thấy số lượng theo trường, không có danh sách hay nội dung hồ sơ giảng viên nào.
        {data && ` Lưu trữ: ${data.storage === "supabase" ? "Supabase" : "file cục bộ"}.`}
      </p>
      <div className="overflow-clip rounded-lg border border-line">
        <table className="w-full border-collapse text-left text-[14px]">
          <thead className="bg-subtle">
            <tr>
              {["Trường", "Tài khoản", "Admin", "Quản lý đơn vị", "Đã khoá", "Hồ sơ", "Công bố"].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(data?.schools ?? []).map((s) => (
              <tr key={s.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-medium">{s.name}</td>
                <td className="px-4 py-3">{s.users}</td>
                <td className="px-4 py-3">{s.admins}</td>
                <td className="px-4 py-3">{s.managers}</td>
                <td className="px-4 py-3">{s.locked}</td>
                <td className="px-4 py-3">{s.profiles}</td>
                <td className="px-4 py-3">{s.publications}</td>
              </tr>
            ))}
            {!data && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted">
                  Đang tải…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProfileView({
  data,
  onClose,
  onPreview,
}: {
  data: { user: User; profile: Profile; masked?: boolean };
  onClose: () => void;
  onPreview: () => void;
}) {
  const { user, profile: p, masked } = data;
  const hidden = "Không hiển thị (thông tin cá nhân)";
  const line = (k: string, v: string) => (
    <div className="grid grid-cols-[160px_1fr] gap-3 border-b border-line py-2 text-[14px]">
      <dt className="text-muted">{k}</dt>
      <dd>{v || "—"}</dd>
    </div>
  );
  return (
    <Modal
      open
      wide
      title={`Hồ sơ: ${p.basic.fullName || user.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Đóng</Button>
          <Button onClick={onPreview}>
            <Eye size={14} /> Xem trước CV
          </Button>
          <a
            href={`/api/export?userId=${user.id}&format=pdf&books=1&awards=1`}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-3.5 text-[13px] font-medium text-white"
          >
            <Download size={14} /> Tải LLKH (PDF)
          </a>
        </>
      }
    >
      {masked && (
        <p className="mb-3 rounded-md border border-line bg-subtle px-3 py-2 text-[13px] text-muted">
          Bạn đang xem với quyền hạn chế: thông tin cá nhân (ngày sinh, CCCD, điện thoại, địa chỉ) được ẩn.
        </p>
      )}
      <dl>
        {line("Email", user.email)}
        {line("Giới tính / Ngày sinh", masked ? `${p.basic.gender} · ${hidden}` : `${p.basic.gender} · ${p.basic.birthDate}`)}
        {line("Chức danh", p.basic.academicTitle)}
        {line("Khoa / Bộ môn", [p.basic.faculty, p.basic.department].filter(Boolean).join(" / "))}
        {line("Điện thoại", masked ? hidden : p.basic.phoneMobile)}
        {line("Đào tạo", p.degrees.map((d) => `${d.level} ${d.major} (${d.year})`).join("; "))}
        {line("Công tác", p.work.map((w) => w.unit).join("; "))}
        {line("Đề tài", `${p.projects.length}`)}
        {line("Công bố", `${p.publications.length}`)}
        {line("Giải thưởng", `${p.awards.length}`)}
        {line("Hướng nghiên cứu", p.extra.researchDirections.join(", "))}
        {line("Thỉnh giảng", p.extra.visiting ? p.extra.visitingFields.join(", ") || "Có" : "Không")}
        <div className="grid grid-cols-[160px_1fr] gap-3 border-b border-line py-2 text-[14px]">
          <dt className="text-muted">Hồ sơ trực tuyến</dt>
          <dd>
            <OnlineLinks online={p.online} empty="—" />
            {p.online?.bio && <p className="mt-2 whitespace-pre-wrap text-[13px] text-muted">{p.online.bio}</p>}
          </dd>
        </div>
      </dl>
      {p.publications.length > 0 && (
        <>
          <p className="mt-5 mb-2 text-[13px] font-medium">Công bố khoa học</p>
          <ul className="space-y-1 text-[14px]">
            {p.publications.map((x) => (
              <li key={x.id} className="flex gap-2">
                <span className="text-faint">{x.year}</span>
                <span>{x.title}</span>
                {x.verify === "verified" && <Badge tone="success">Đã xác minh</Badge>}
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}

interface Report {
  year: string;
  labels: string[];
  min: number;
  rows: { name: string; lecturers: number; total: number; byPeriod: number[]; projects: number; passed: number; failed: number; q: number[] }[];
}

function ReportTab() {
  const [group, setGroup] = useState("faculty");
  const [period, setPeriod] = useState("quarter");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [min, setMin] = useState("0");
  const [data, setData] = useState<Report | null>(null);

  const params = new URLSearchParams({ group, period, year, min });
  const key = params.toString();
  useEffect(() => {
    let alive = true;
    fetch(`/api/admin/report?${key}`)
      .then((r) => r.json())
      .then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [key]);

  const years = Array.from({ length: 6 }, (_, i) => String(new Date().getFullYear() - i));
  return (
    <div>
      <div className="grid grid-cols-5 items-end gap-3">
        <SelectInput value={group} placeholder="" onChange={(e) => setGroup(e.target.value || "faculty")} options={[{ value: "faculty", label: "Theo Khoa" }, { value: "department", label: "Theo Bộ môn" }]} />
        <SelectInput value={period} placeholder="" onChange={(e) => setPeriod(e.target.value || "quarter")} options={[{ value: "month", label: "Theo tháng" }, { value: "quarter", label: "Theo quý" }, { value: "year", label: "Theo năm" }]} />
        <SelectInput value={year} placeholder="" onChange={(e) => setYear(e.target.value || years[0])} options={years} />
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">Số bài tối thiểu / GV để “đạt”</span>
          <TextInput type="number" min={0} value={min} onChange={(e) => setMin(e.target.value)} />
        </label>
        <a
          href={`/api/admin/report?${key}&format=csv`}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-line-strong text-[13px] font-medium hover:bg-subtle"
        >
          <Download size={14} /> Xuất báo cáo (CSV)
        </a>
      </div>

      <div className="mt-5 overflow-clip rounded-lg border border-line">
        <table className="w-full min-w-[800px] border-collapse text-left text-[14px]">
          <thead className="sticky top-0 z-[1] bg-subtle shadow-[0_1px_0_var(--color-line)]">
            <tr>
              <th className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">{group === "faculty" ? "Khoa" : "Khoa / Bộ môn"}</th>
              <th className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">GV</th>
              <th className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">Công bố {data?.year}</th>
              {data?.labels.map((l) => (
                <th key={l} className="border-b border-line px-3 py-3 text-[13px] font-semibold text-muted">{l}</th>
              ))}
              <th className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">Đề tài</th>
              {["Q1", "Q2", "Q3", "Q4"].map((h) => (
                <th key={h} className="border-b border-line px-3 py-3 text-[13px] font-semibold text-accent">{h}</th>
              ))}
              {data && data.min > 0 && (
                <>
                  <th className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">Đạt</th>
                  <th className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">Không đạt</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {data?.rows.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-muted">Chưa có dữ liệu.</td></tr>
            )}
            {data?.rows.map((r) => (
              <tr key={r.name} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3">{r.lecturers}</td>
                <td className="px-4 py-3 font-medium">{r.total}</td>
                {r.byPeriod.map((n, i) => (
                  <td key={i} className="px-3 py-3 text-muted">{n}</td>
                ))}
                <td className="px-4 py-3">{r.projects}</td>
                {r.q.map((n, i) => (
                  <td key={i} className="px-3 py-3 text-accent-strong">{n}</td>
                ))}
                {data.min > 0 && (
                  <>
                    <td className="px-4 py-3 text-success">{r.passed}</td>
                    <td className="px-4 py-3 text-danger">{r.failed}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AuditTab() {
  const [items, setItems] = useState<{ id: string; actorEmail: string; action: string; target?: string; detail?: string; at: string }[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/audit")
      .then((r) => r.json())
      .then((d) => alive && setItems(d.items ?? []));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <div>
      <p className="mb-3 text-[14px] text-muted">
        Các thao tác nhạy cảm của quản trị viên (duyệt/khoá tài khoản, đổi vai trò, xuất dữ liệu, ghép nghiên cứu). 100 dòng gần nhất.
      </p>
      <div className="overflow-clip rounded-lg border border-line">
        <table className="w-full min-w-[760px] border-collapse text-left text-[14px]">
          <thead className="sticky top-0 z-[1] bg-subtle shadow-[0_1px_0_var(--color-line)]">
            <tr>
              {["Thời gian", "Người thực hiện", "Hành động", "Đối tượng", "Chi tiết"].map((h) => (
                <th key={h} className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items && items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  Chưa có thao tác nào được ghi lại.
                </td>
              </tr>
            )}
            {items?.map((a) => (
              <tr key={a.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 text-muted">{new Date(a.at).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}</td>
                <td className="px-4 py-3">{a.actorEmail}</td>
                <td className="px-4 py-3 text-[13px]">{a.action}</td>
                <td className="px-4 py-3">{a.target || "—"}</td>
                <td className="px-4 py-3 text-muted">{a.detail || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MatchTab({ flash }: { flash: (m: string, t?: "success" | "danger") => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<null | {
    engine: string;
    candidates: number;
    notificationsSent: number;
    pairs: { aName: string; bName: string; score: number; reason: string }[];
  }>(null);

  async function run() {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/match", { method: "POST" });
      if (!r.ok) {
        const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean };
        if (d.reauth && askReauth(d.error)) return;
        return flash(d.error ?? "Không chạy được ghép cặp", "danger");
      }
      const d = await r.json();
      setResult(d);
      flash(`Đã gửi ${d.notificationsSent} thông báo`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl">
      <p className="text-[14px] text-muted">
        Ghép các giảng viên đang có nhu cầu nghiên cứu theo hướng nghiên cứu gần nhau. Kết quả được gửi thành thông báo riêng tới trang của từng người.
      </p>
      <Button variant="primary" className="mt-4 h-11 px-5" onClick={run} disabled={busy}>
        <Sparkles size={15} /> {busy ? "Đang ghép…" : "Chạy ghép hướng nghiên cứu"}
      </Button>

      {result && (
        <div className="mt-6">
          <p className="text-[13px] text-muted">
            {result.candidates} giảng viên tham gia · {result.pairs.length} cặp đề xuất · bộ ghép:{" "}
            <b>{result.engine === "ai" ? "AI" : "từ khoá (chưa bật AI)"}</b>
          </p>
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
            {result.pairs.length === 0 && <li className="px-5 py-8 text-center text-[14px] text-muted">Chưa tìm thấy cặp phù hợp.</li>}
            {result.pairs.map((p, i) => (
              <li key={i} className="flex items-center gap-4 px-5 py-3.5 text-[14px]">
                <span className="flex-1">
                  <b>{p.aName}</b> ↔ <b>{p.bName}</b>
                  <span className="block text-[13px] text-muted">{p.reason}</span>
                </span>
                <Badge tone="accent">{Math.round(p.score * 100)}%</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
