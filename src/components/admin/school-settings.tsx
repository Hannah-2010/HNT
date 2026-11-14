"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { SearchSelect } from "@/components/ui/inputs";
import { Badge, Button, SelectInput, TextInput } from "@/components/ui/primitives";
import { askReauth } from "./reauth";

interface SchoolData {
  id: string;
  name: string;
  defaults: { faculties: string[]; ministry: string };
  current: { faculties: string[]; departments: Record<string, string[]>; ministry: string };
  /** Admin đã đặt cơ quan chủ quản riêng (khác "dùng mặc định"). */
  ministryCustomized: boolean;
  /** Hỗ trợ kỹ thuật tạm thời cho nhà phát triển. */
  support: { active: boolean; until: string | null; by: string | null };
  usage: {
    facultyCounts: Record<string, number>;
    deptCounts: Record<string, number>;
    unlisted: { faculty: string; department: string; count: number }[];
  };
  agencies: string[];
}

/** Mục chọn cơ quan chủ quản: dùng mặc định của trường / chọn trong danh bạ / không có. */
type MinistryMode = "default" | "custom" | "none";

const h3 = "font-display text-[17px] font-semibold";
const hint = "mt-1 text-[13px] text-muted";

/** Cài đặt trường: cơ quan chủ quản, danh sách khoa, danh sách bộ môn chuẩn của từng khoa (admin trường tự quản lý, không cần sửa code). */
export function SchoolSettingsTab({ flash }: { flash: (m: string, t?: "success" | "danger") => void }) {
  const [data, setData] = useState<SchoolData | null>(null);
  const [faculties, setFaculties] = useState<string[]>([]);
  const [departments, setDepartments] = useState<Record<string, string[]>>({});
  const [mode, setMode] = useState<MinistryMode>("default");
  const [ministry, setMinistry] = useState("");
  const [facDraft, setFacDraft] = useState("");
  const [depFaculty, setDepFaculty] = useState("");
  const [depDraft, setDepDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const apply = (d: SchoolData) => {
    setData(d);
    setFaculties(d.current.faculties);
    setDepartments(d.current.departments);
    setMode(!d.ministryCustomized ? "default" : d.current.ministry === "" ? "none" : "custom");
    setMinistry(d.current.ministry);
    setDepFaculty((f) => (d.current.faculties.includes(f) ? f : (d.current.faculties[0] ?? "")));
  };
  const load = async () => {
    const r = await fetch("/api/admin/school");
    if (r.ok) apply((await r.json()) as SchoolData);
  };
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/school")
      .then((r) => r.json())
      .then((d: SchoolData) => alive && apply(d));
    return () => {
      alive = false;
    };
  }, []);

  if (!data) return <p className="text-[14px] text-muted">Đang tải…</p>;

  const facCount = (f: string) => data.usage.facultyCounts[f] ?? 0;
  const depCount = (f: string, d: string) => data.usage.deptCounts[`${f}|${d}`] ?? 0;
  const deps = departments[depFaculty] ?? [];
  const unlistedHere = data.usage.unlisted.filter((x) => x.faculty === depFaculty && !deps.includes(x.department));

  const effectiveMinistry = mode === "default" ? data.defaults.ministry : mode === "none" ? "" : ministry.trim().toUpperCase();
  const dirty =
    JSON.stringify(faculties) !== JSON.stringify(data.current.faculties) ||
    JSON.stringify(departments) !== JSON.stringify(data.current.departments) ||
    effectiveMinistry !== data.current.ministry;

  const addFaculty = () => {
    const t = facDraft.replace(/\s+/g, " ").trim();
    if (!t) return;
    if (faculties.some((f) => f.toLowerCase() === t.toLowerCase())) return flash("Khoa này đã có trong danh sách", "danger");
    setFaculties([...faculties, t]);
    setFacDraft("");
    if (!depFaculty) setDepFaculty(t);
  };
  const removeFaculty = (f: string) => {
    setFaculties(faculties.filter((x) => x !== f));
    setDepartments(Object.fromEntries(Object.entries(departments).filter(([k]) => k !== f)));
    if (depFaculty === f) setDepFaculty(faculties.find((x) => x !== f) ?? "");
  };
  const addDept = (name: string) => {
    const t = name.replace(/\s+/g, " ").trim();
    if (!t || !depFaculty) return;
    if (deps.some((d) => d.toLowerCase() === t.toLowerCase())) return flash("Bộ môn này đã có trong danh sách", "danger");
    setDepartments({ ...departments, [depFaculty]: [...deps, t] });
    setDepDraft("");
  };
  const removeDept = (d: string) => {
    const left = deps.filter((x) => x !== d);
    const next = { ...departments };
    if (left.length) next[depFaculty] = left;
    else delete next[depFaculty];
    setDepartments(next);
  };

  async function setSupport(hours: number | null) {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/support", {
        method: hours ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: hours ? JSON.stringify({ hours }) : undefined,
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean };
      if (!r.ok) {
        if (d.reauth && askReauth(d.error)) return;
        return flash(d.error ?? "Không thực hiện được", "danger");
      }
      flash(hours ? `Đã cho phép hỗ trợ kỹ thuật trong ${hours} giờ` : "Đã thu hồi quyền hỗ trợ kỹ thuật");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/school", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faculties, departments, ministry: mode === "default" ? null : effectiveMinistry }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean };
      if (!r.ok) {
        if (d.reauth && askReauth(d.error)) return;
        return flash(d.error ?? "Không lưu được", "danger");
      }
      flash("Đã lưu cài đặt trường");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-[860px]">
      <section>
        <h3 className={h3}>Cơ quan chủ quản (in đầu lý lịch)</h3>
        <p className={hint}>Dòng “BỘ, NGÀNH” trên mẫu lý lịch. Nếu giảng viên ghi nơi công tác là một trường có trong danh bạ thì hệ thống tự lấy Bộ của trường đó; mục này là giá trị dùng khi không nhận ra.</p>
        <div className="mt-3 space-y-2">
          {(
            [
              ["default", `Mặc định của hệ thống: ${data.defaults.ministry || "không có"}`],
              ["custom", "Chọn cơ quan chủ quản khác"],
              ["none", "Không có cơ quan chủ quản (bỏ dòng này trên lý lịch)"],
            ] as [MinistryMode, string][]
          ).map(([id, label]) => (
            <label key={id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${mode === id ? "border-accent" : "border-line"}`}>
              <input type="radio" name="ministry-mode" checked={mode === id} onChange={() => setMode(id)} className="mt-1 accent-[var(--accent)]" />
              <span className="min-w-0 flex-1 text-[14px]">
                {label}
                {id === "custom" && mode === "custom" && (
                  <span className="mt-2 block">
                    <SearchSelect value={ministry} options={data.agencies} allowOther otherPlaceholder="Nhập tên cơ quan chủ quản…" onChange={setMinistry} />
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="mt-9">
        <h3 className={h3}>Danh sách khoa</h3>
        <p className={hint}>Giảng viên chọn khoa trong danh sách này. Khoa đang có giảng viên thì không xoá được.</p>
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {faculties.map((f) => (
            <li key={f} className="flex items-center gap-3 px-4 py-2.5 text-[14px]">
              <span className="flex-1">{f}</span>
              {facCount(f) > 0 && <Badge tone="accent">{facCount(f)} giảng viên</Badge>}
              <button
                type="button"
                aria-label={`Xoá khoa ${f}`}
                title={facCount(f) > 0 ? "Khoa đang có giảng viên" : "Xoá khoa"}
                disabled={facCount(f) > 0}
                onClick={() => removeFaculty(f)}
                className="rounded p-1 text-muted hover:bg-subtle hover:text-danger disabled:opacity-30"
              >
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addFaculty();
          }}
        >
          <TextInput value={facDraft} onChange={(e) => setFacDraft(e.target.value)} placeholder="Thêm khoa, vd. Khoa Ngoại ngữ" aria-label="Tên khoa mới" />
          <Button type="submit" className="shrink-0">
            <Plus size={14} /> Thêm khoa
          </Button>
        </form>
      </section>

      <section className="mt-9">
        <h3 className={h3}>Bộ môn chuẩn của từng khoa</h3>
        <p className={hint}>
          Khoa có danh sách bộ môn thì giảng viên chọn trong danh sách (không gõ tự do), nhờ đó phân quyền trưởng khoa/bộ môn và thống kê chính xác. Khoa chưa có danh sách thì vẫn nhập tự do.
        </p>
        <div className="mt-3 max-w-md">
          <SelectInput value={depFaculty} onChange={(e) => setDepFaculty(e.target.value)} options={faculties} placeholder="— Chọn khoa —" aria-label="Khoa" />
        </div>
        {depFaculty && (
          <>
            <ul className="mt-3 flex flex-wrap gap-2">
              {deps.length === 0 && <li className="text-[13px] text-faint">Chưa có bộ môn chuẩn — giảng viên đang nhập tự do.</li>}
              {deps.map((d) => (
                <li key={d} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-bg py-1 pr-1.5 pl-3 text-[13px]">
                  {d}
                  {depCount(depFaculty, d) > 0 && <span className="text-faint">({depCount(depFaculty, d)})</span>}
                  <button type="button" aria-label={`Xoá bộ môn ${d}`} onClick={() => removeDept(d)} className="rounded-full p-0.5 text-muted hover:bg-subtle hover:text-danger">
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addDept(depDraft);
              }}
            >
              <TextInput value={depDraft} onChange={(e) => setDepDraft(e.target.value)} placeholder="Thêm bộ môn" aria-label="Tên bộ môn mới" />
              <Button type="submit" className="shrink-0">
                <Plus size={14} /> Thêm bộ môn
              </Button>
            </form>
            {unlistedHere.length > 0 && (
              <div className="mt-4 rounded-lg border border-line bg-subtle p-3">
                <p className="text-[13px] font-medium">Giảng viên đang dùng nhưng chưa có trong danh sách chuẩn:</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {unlistedHere.map((x) => (
                    <li key={x.department}>
                      <button
                        type="button"
                        onClick={() => addDept(x.department)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-bg px-3 py-1 text-[13px] hover:border-accent"
                      >
                        <Plus size={12} /> {x.department} <span className="text-faint">({x.count})</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      <section className="mt-9">
        <h3 className={h3}>Hỗ trợ kỹ thuật tạm thời</h3>
        <p className={hint}>
          Thường ngày nhà phát triển không xem được hồ sơ giảng viên. Khi cần sửa lỗi bằng dữ liệu thật, bạn có thể cho phép trong một khoảng thời gian: nhà phát triển chỉ xem được thành tích khoa học (thông tin cá nhân bị ẩn),
          mỗi lần xem đều ghi nhật ký, hết hạn tự tắt và bạn có thể thu hồi bất cứ lúc nào. Thao tác này có hiệu lực ngay, không cần bấm “Lưu cài đặt”.
        </p>
        {data.support.active ? (
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-line bg-subtle px-4 py-3 text-[14px]">
            <Badge tone="warning">Đang bật</Badge>
            <span className="flex-1">Đến {new Date(data.support.until ?? "").toLocaleString("vi-VN")} (cấp bởi {data.support.by})</span>
            <Button variant="danger" disabled={busy} onClick={() => setSupport(null)}>
              Thu hồi ngay
            </Button>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[14px] text-muted">Đang tắt. Cho phép trong:</span>
            {[8, 24, 72].map((h) => (
              <Button key={h} disabled={busy} onClick={() => setSupport(h)}>
                {h} giờ
              </Button>
            ))}
          </div>
        )}
      </section>

      <div className="mt-10 flex items-center gap-3 border-t border-line pt-5">
        <Button variant="primary" disabled={!dirty || busy} onClick={save}>
          {busy ? "Đang lưu…" : "Lưu cài đặt"}
        </Button>
        {dirty && <span className="text-[13px] text-muted">Có thay đổi chưa lưu.</span>}
      </div>
    </div>
  );
}
