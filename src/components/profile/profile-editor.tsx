"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ChevronDown, ExternalLink, FileText, Pencil, Plus, Search, X } from "lucide-react";
import { uploadPdf } from "@/lib/upload-client";
import {
  Badge,
  Button,
  Field,
  Modal,
  PageHeader,
  Reveal,
  SelectInput,
  Tabs,
  TextArea,
  TextInput,
  Toast,
  useToast,
  VerifyIcon,
} from "@/components/ui/primitives";
import {
  AWARD_KINDS,
  BUDGET_UNITS,
  COUNTRIES,
  ETHNICITIES,
  LANGUAGES,
  LANGUAGE_LEVELS,
  POSITIONS,
  PROJECT_LEVELS,
  PROJECT_RANKS,
  PROJECT_ROLES,
  PROVINCES,
  PUB_FORMS,
  SYSTEMS,
  TEACHING_FIELDS,
  WORK_ROLES,
  YEARS,
} from "@/lib/constants";
import {
  DEGREE_LABEL,
  DEGREE_RANK,
  THESIS_LABEL,
  canUse,
  highestDegreeRank,
  uid,
  validateProfile,
  MIN_DEGREE,
} from "@/lib/rules";
import type {
  Award,
  Degree,
  DegreeLevel,
  Language,
  Profile,
  Project,
  Publication,
  PubKind,
  Subject,
  WorkItem,
} from "@/lib/types";
import { DateInput, DigitsInput, FieldAdder, SearchSelect, SuggestInput } from "@/components/ui/inputs";
import {
  BIO_MAX,
  MAX_OTHER_LINKS,
  NO_END_YEAR_RANKS,
  ONLINE_LINKS,
  citizenIdError,
  orcidError,
  phoneError,
  projectError,
  urlError,
  profileTabCounts,
} from "@/lib/rules";
import { OnlineLinks } from "./online-links";
import { AddressField } from "./address-field";
import { RecordModal, type FieldDef } from "./record-modal";
import { AFTER_PROFILE_HREF, PROFILE_TABS } from "@/lib/nav-tabs";
import { agencyOfInstitution, suggestInstitutions } from "@/lib/universities";
import { setNavCounts } from "@/components/layout/nav-counts";
import { replaceUrl } from "@/components/ui/use-url-tab";
import { RecordTable } from "./record-table";

type TabId = "basic" | "education" | "work" | "projects" | "publications" | "awards" | "extra" | "online";
const TAB_IDS: TabId[] = ["basic", "education", "work", "projects", "publications", "awards", "extra", "online"];

/** Gợi ý cơ quan chủ quản sẽ in ở đầu lý lịch, suy ra từ tên nơi công tác. */
function agencyHint(workUnit: string): string | undefined {
  if (!workUnit.trim()) return undefined;
  const a = agencyOfInstitution(workUnit);
  if (a === null) return "Chưa nhận ra tên trường trong danh bạ: lý lịch dùng cơ quan chủ quản mặc định của trường bạn đăng ký.";
  return a ? `Cơ quan chủ quản in trên lý lịch: ${a}` : "Trường không có cơ quan chủ quản: dòng này để trống trên lý lịch.";
}

const levelOptions = (Object.keys(DEGREE_LABEL) as DegreeLevel[]).map((v) => ({ value: v, label: DEGREE_LABEL[v] }));

const monthYear = (v: string) => {
  const m = v.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[2]}/${m[1]}` : v;
};

export function ProfileEditor({ initial, faculties, departments }: { initial: Profile; faculties: string[]; departments: Record<string, string[]> }) {
  const params = useSearchParams();
  const startTab = params.get("tab") as TabId | null;
  // Đi từ trang nhập CV: mở sẵn hộp thoại thêm công bố.
  const openAddPublication = params.get("add") === "publication";
  const router = useRouter();
  const path = usePathname();
  const [tab, setTabState] = useState<TabId>(
    openAddPublication ? "publications" : startTab && TAB_IDS.includes(startTab) ? startTab : "basic",
  );
  // Giữ ?tab= khớp với tab đang mở để sidebar tô đúng thẻ con.
  // Các ?tab= do chính trình soạn thảo đẩy lên URL, theo thứ tự: URL cập nhật trễ thì không được kéo tab lùi lại.
  const [ownTabs, setOwnTabs] = useState<TabId[]>([]);
  const setTab = (next: TabId) => {
    setTabState(next);
    setOwnTabs((o) => [...o, next]);
    document.getElementById("app-scroll")?.scrollTo({ top: 0 });
    replaceUrl(`${path}?tab=${next}`);
  };
  const [profile, setProfile] = useState<Profile>(initial);
  const [saved, setSaved] = useState<Profile>(initial);
  const [editing, setEditing] = useState(openAddPublication);
  const [saving, setSaving] = useState(false);
  const { toast, flash } = useToast();
  const [modal, setModal] = useState<null | { kind: string; record?: unknown }>(
    openAddPublication ? { kind: "publication" } : null,
  );
  const [addMenu, setAddMenu] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);
  // Bấm ra ngoài hoặc Esc thì đóng menu "Thêm" (trước đây menu chỉ đóng khi chọn một mục)
  useEffect(() => {
    if (!addMenu) return;
    const close = (e: MouseEvent) => {
      if (!addMenuRef.current?.contains(e.target as Node)) setAddMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAddMenu(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [addMenu]);
  const [eduTab, setEduTab] = useState<"degrees" | "languages">("degrees");
  const [pubTab, setPubTab] = useState<PubKind>("journal");
  const [query, setQuery] = useState("");
  const [pendingTab, setPendingTab] = useState<TabId | null>(null); // tab định chuyển sang khi còn thay đổi chưa lưu

  const dirty = useMemo(() => JSON.stringify(profile) !== JSON.stringify(saved), [profile, saved]);
  const rank = highestDegreeRank(profile);

  // Nhắc lưu khi đóng/tải lại trang lúc còn thay đổi chưa lưu.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  // Bấm thẻ con trên sidebar đổi ?tab= → chuyển tab (có nhắc lưu nếu còn thay đổi).
  const urlTab = startTab && TAB_IDS.includes(startTab) ? startTab : null;
  const [seenUrlTab, setSeenUrlTab] = useState(urlTab);
  if (urlTab !== seenUrlTab) {
    setSeenUrlTab(urlTab);
    const own = urlTab ? ownTabs.indexOf(urlTab) : -1;
    if (own >= 0) setOwnTabs(ownTabs.slice(own + 1));
    else if (urlTab && urlTab !== tab) {
      if (editing && dirty) setPendingTab(urlTab);
      else setTabState(urlTab);
    }
  }

  /** Nút "Tiếp": sang thẻ kế tiếp, hết thẻ thì sang trang kế tiếp trong sidebar. Còn thay đổi chưa lưu thì hỏi trước. */
  const goNext = () => {
    const next = PROFILE_TABS[PROFILE_TABS.findIndex((t) => t.id === tab) + 1];
    if (next) {
      if (editing && dirty) setPendingTab(next.id as TabId);
      else setTab(next.id as TabId);
    } else if (!(editing && dirty) || confirm("Bạn có thay đổi chưa lưu. Rời trang này mà không lưu?")) {
      router.push(AFTER_PROFILE_HREF);
    }
  };

  // Sidebar hiện số lượng từng thẻ, cập nhật ngay khi thêm/xoá dòng.
  useEffect(() => {
    setNavCounts(profileTabCounts(profile));
    return () => setNavCounts(null);
  }, [profile]);

  const patch = (fn: (p: Profile) => Profile) => setProfile((p) => fn(p));
  const setBasic = (b: Partial<Profile["basic"]>) => patch((p) => ({ ...p, basic: { ...p.basic, ...b } }));
  const upsert = <K extends "degrees" | "languages" | "work" | "projects" | "publications" | "awards" | "subjects">(
    key: K,
    rec: Profile[K][number],
  ) =>
    patch((p) => {
      const list = p[key] as { id: string }[];
      const exists = list.some((x) => x.id === rec.id);
      return { ...p, [key]: exists ? list.map((x) => (x.id === rec.id ? rec : x)) : [...list, rec] };
    });
  const remove = (key: "degrees" | "languages" | "work" | "projects" | "publications" | "awards" | "subjects", id: string) => {
    if (!confirm("Xoá mục này?")) return;
    patch((p) => ({ ...p, [key]: (p[key] as { id: string }[]).filter((x) => x.id !== id) }));
  };

  async function persist(next: Profile) {
    const errors = validateProfile(next);
    if (errors.length) {
      flash(errors.join(" "), "danger");
      return false;
    }
    setSaving(true);
    try {
      const r = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const data = await r.json();
      if (!r.ok) {
        flash(data.error ?? "Không lưu được hồ sơ", "danger");
        return false;
      }
      setProfile(data.profile);
      setSaved(data.profile);
      return true;
    } catch {
      flash("Mất kết nối, chưa lưu được", "danger");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    if (await persist(profile)) {
      setEditing(false);
      flash("Đã lưu hồ sơ");
    }
  }
  const cancel = () => {
    if (dirty && !confirm("Huỷ các thay đổi chưa lưu?")) return;
    setProfile(saved);
    setEditing(false);
  };

  // ---------- Thông tin cơ bản ----------
  const b = profile.basic;
  const basicTab = (
    <div className="grid grid-cols-12 gap-x-4 gap-y-3.5">
      <Field label="Họ và tên" className="col-span-3">
        <TextInput value={b.fullName} disabled={!editing} onChange={(e) => setBasic({ fullName: e.target.value })} />
      </Field>
      <Field label="Giới tính" className="col-span-2">
        <SelectInput
          value={b.gender}
          disabled={!editing}
          options={["Nam", "Nữ"]}
          placeholder="—"
          onChange={(e) => setBasic({ gender: (e.target.value || "Nam") as "Nam" | "Nữ" })}
        />
      </Field>
      <Field label="Ngày sinh" className="col-span-2" plain>
        <DateInput value={b.birthDate} disabled={!editing} onChange={(v) => setBasic({ birthDate: v })} />
      </Field>
      <Field label="Dân tộc" className="col-span-2" plain>
        <SearchSelect value={b.ethnicity} disabled={!editing} options={ETHNICITIES} onChange={(v) => setBasic({ ethnicity: v })} />
      </Field>
      <Field label="Số CCCD" className="col-span-3" plain>
        <DigitsInput value={b.citizenId} disabled={!editing} maxLength={12} validate={citizenIdError} placeholder="12 chữ số" onChange={(v) => setBasic({ citizenId: v })} />
      </Field>

      <Field label="Nơi sinh (tỉnh/thành)" className="col-span-3" plain>
        <SearchSelect value={b.birthPlace} disabled={!editing} options={PROVINCES} onChange={(v) => setBasic({ birthPlace: v })} />
      </Field>
      <Field label="Quê quán (tỉnh/thành)" className="col-span-3" plain>
        <SearchSelect value={b.hometown} disabled={!editing} options={PROVINCES} onChange={(v) => setBasic({ hometown: v })} />
      </Field>
      <Field label="Ngày cấp CCCD" className="col-span-2" plain>
        <DateInput value={b.citizenIssuedDate} disabled={!editing} min={b.birthDate || undefined} onChange={(v) => setBasic({ citizenIssuedDate: v })} />
      </Field>
      <Field label="Nơi cấp CCCD" className="col-span-4" plain>
        <SearchSelect value={b.citizenIssuedPlace} disabled={!editing} options={["Cục Cảnh sát QLHC về TTXH", ...PROVINCES]} onChange={(v) => setBasic({ citizenIssuedPlace: v })} />
      </Field>

      <Field label="Chức vụ (hiện tại hoặc trước khi nghỉ hưu)" className="col-span-4" plain>
        <SearchSelect
          value={b.position}
          disabled={!editing}
          options={POSITIONS}
          allowOther
          otherPlaceholder="Nhập chức vụ của bạn"
          onChange={(v) => setBasic({ position: v })}
        />
      </Field>
      <Field label="Khoa" className="col-span-4" plain>
        <SearchSelect
          value={b.faculty}
          disabled={!editing}
          options={faculties}
          // Đổi khoa: bộ môn cũ không thuộc khoa mới thì xoá để chọn lại
          onChange={(v) => setBasic({ faculty: v, ...(departments[v] && !departments[v].includes(b.department) ? { department: "" } : {}) })}
        />
      </Field>
      <Field label="Bộ môn" className="col-span-4" plain={Boolean(departments[b.faculty])}>
        {/* Trường đã có danh sách bộ môn chuẩn cho khoa này thì chọn trong danh sách, chưa có thì nhập tự do */}
        {departments[b.faculty] ? (
          <SearchSelect value={b.department} disabled={!editing} options={departments[b.faculty]} onChange={(v) => setBasic({ department: v })} />
        ) : (
          <TextInput value={b.department} disabled={!editing} onChange={(e) => setBasic({ department: e.target.value })} />
        )}
      </Field>

      <Field label="Đơn vị công tác" className="col-span-8" hint={agencyHint(b.workUnit)}>
        <SuggestInput
          value={b.workUnit}
          disabled={!editing}
          placeholder="Gõ tên trường để chọn từ danh sách gợi ý"
          suggest={(q) => suggestInstitutions(q).map((s) => ({ name: s.name, note: s.agency || "Không có cơ quan chủ quản" }))}
          onChange={(v) => setBasic({ workUnit: v })}
        />
      </Field>
      <Field label="Email" className="col-span-4" hint="Email gắn với tài khoản Google, không thể đổi.">
        <TextInput value={b.email} disabled readOnly />
      </Field>

      <Field label="Chỗ ở riêng hoặc địa chỉ liên lạc" className="col-span-12">
        <AddressField
          value={b.address}
          mapUrl={b.addressMapUrl}
          disabled={!editing}
          onChange={(address, addressMapUrl) => setBasic({ address, addressMapUrl })}
        />
      </Field>

      <Field label="Điện thoại cơ quan (CQ)" className="col-span-3" plain>
        <DigitsInput value={b.phoneOffice} disabled={!editing} maxLength={10} validate={phoneError} placeholder="10 chữ số" onChange={(v) => setBasic({ phoneOffice: v })} />
      </Field>
      <Field label="Điện thoại nhà riêng (NR)" className="col-span-3" plain>
        <DigitsInput value={b.phoneHome} disabled={!editing} maxLength={10} validate={phoneError} placeholder="10 chữ số" onChange={(v) => setBasic({ phoneHome: v })} />
      </Field>
      <Field label="Di động (DĐ)" className="col-span-3" plain>
        <DigitsInput value={b.phoneMobile} disabled={!editing} maxLength={10} validate={phoneError} placeholder="10 chữ số" onChange={(v) => setBasic({ phoneMobile: v })} />
      </Field>
      <Field label="Fax" className="col-span-3">
        <TextInput value={b.fax} disabled={!editing} onChange={(e) => setBasic({ fax: e.target.value })} />
      </Field>
    </div>
  );

  // ---------- Đào tạo ----------
  type EduRow = { id: string; kind: "degree" | "title"; name: string; major: string; year: string; place: string; thesis: string };
  const eduRows: EduRow[] = [
    ...profile.degrees.map((d) => ({
      id: d.id,
      kind: "degree" as const,
      name: DEGREE_LABEL[d.level].split(" (")[0],
      major: d.major,
      year: d.year,
      place: [d.institution, d.country].filter(Boolean).join(", "),
      thesis: d.thesis ? `${THESIS_LABEL[d.level].replace("Tên ", "")}: ${d.thesis}` : "",
    })),
    ...(b.academicTitle
      ? [{ id: "title", kind: "title" as const, name: b.academicTitle, major: b.academicTitleMajor, year: b.academicTitleYear, place: "", thesis: "" }]
      : []),
  ].sort((a, c) => (c.year || "").localeCompare(a.year || ""));

  const educationTab = (
    <div>
      <Tabs
        value={eduTab}
        onChange={(v) => setEduTab(v as typeof eduTab)}
        tabs={[
          { id: "degrees", label: "Học hàm – Học vị", count: eduRows.length },
          { id: "languages", label: "Ngoại ngữ", count: profile.languages.length },
        ]}
        className="mb-5"
      />
      {eduTab === "degrees" ? (
        <RecordTable
          editing={editing}
          rows={eduRows}
          columns={[
            { label: "Học hàm / Học vị", render: (r) => <span className="font-medium">{r.name}</span> },
            { label: "Ngành/Chuyên ngành", render: (r) => r.major || "—" },
            { label: "Nơi đào tạo", render: (r) => r.place || "—" },
            { label: "Năm", render: (r) => r.year || "—" },
            { label: "Khóa luận / Luận văn / Luận án", render: (r) => r.thesis || "—" },
          ]}
          onEdit={(r) =>
            r.kind === "title"
              ? setModal({ kind: "title" })
              : setModal({ kind: "degree", record: profile.degrees.find((d) => d.id === r.id) })
          }
          onDelete={(r) =>
            r.kind === "title"
              ? confirm("Xoá học hàm?") && setBasic({ academicTitle: "", academicTitleYear: "", academicTitleMajor: "" })
              : remove("degrees", r.id)
          }
        />
      ) : (
        <RecordTable
          editing={editing}
          rows={profile.languages}
          columns={[
            { label: "Ngôn ngữ", render: (r) => <span className="font-medium">{r.language}</span> },
            { label: "Mức độ thành thạo", render: (r) => r.level },
            { label: "Chứng chỉ liên quan", render: (r) => r.note || "—" },
          ]}
          onEdit={(r) => setModal({ kind: "language", record: r })}
          onDelete={(r) => remove("languages", r.id)}
        />
      )}
    </div>
  );

  // ---------- Công tác ----------
  const workTab = (
    <RecordTable
      editing={editing}
      rows={[...profile.work].sort((a, c) => c.from.localeCompare(a.from))}
      columns={[
        { label: "Từ", render: (r) => monthYear(r.from) },
        { label: "Đến", render: (r) => (r.to ? monthYear(r.to) : "Hiện nay") },
        { label: "Đơn vị công tác", render: (r) => r.unit },
        { label: "Chức danh", render: (r) => r.role },
        { label: "Mô tả công việc", render: (r) => r.desc || "—" },
      ]}
      onEdit={(r) => setModal({ kind: "work", record: r })}
      onDelete={(r) => remove("work", r.id)}
    />
  );

  // ---------- Đề tài ----------
  const projectsTab = (
    <RecordTable
      editing={editing}
      rows={profile.projects}
      columns={[
        { label: "TT", render: (_, i) => i + 1, className: "w-12" },
        { label: "Tên đề tài nghiên cứu", render: (r) => r.name },
        { label: "Năm bắt đầu", render: (r) => r.startYear || "—" },
        { label: "Năm nghiệm thu", render: (r) => r.endYear || "—" },
        { label: "Đề tài cấp", render: (r) => r.level },
        { label: "Chức vụ", render: (r) => r.role },
        { label: "Xếp hạng", render: (r) => r.rank || "—" },
        { label: "Kinh phí", render: (r) => (r.budget ? `${r.budget} ${r.budgetUnit}` : "—") },
      ]}
      onEdit={(r) => setModal({ kind: "project", record: r })}
      onDelete={(r) => remove("projects", r.id)}
    />
  );

  // ---------- Công bố ----------
  async function verify(pub: Publication) {
    flash("Đang kiểm tra bài báo…");
    const q = pub.doi ? `doi=${encodeURIComponent(pub.doi)}` : `title=${encodeURIComponent(pub.title)}`;
    try {
      const r = await fetch(`/api/verify?${q}`);
      const data = await r.json();
      if (!r.ok) return flash(data.error ?? "Không kiểm tra được", "danger");
      const next: Profile = {
        ...profile,
        publications: profile.publications.map((p) =>
          p.id === pub.id ? { ...p, verify: data.verify, verifyUrl: data.url ?? "", doi: p.doi || data.found?.doi || "" } : p,
        ),
      };
      setProfile(next);
      if (!dirty) {
        await persist(next);
      }
      flash(data.verify === "verified" ? "Đã xác minh: bài báo tồn tại trên Crossref" : "Không tìm thấy bài báo trên Crossref — hãy kiểm tra lại thông tin", data.verify === "verified" ? "success" : "danger");
    } catch {
      flash("Không kiểm tra được", "danger");
    }
  }

  const pubRows = profile.publications.filter(
    (p) =>
      p.kind === pubTab &&
      `${p.title} ${p.authors} ${p.venue}`.toLowerCase().includes(query.toLowerCase()),
  );
  const verifyCell = (p: Publication) => (
    <div className="flex flex-col items-start gap-1">
      {p.verify === "verified" ? (
        <a href={p.verifyUrl || undefined} target="_blank" rel="noreferrer">
          <VerifyIcon verified label="Đã xác minh" />
        </a>
      ) : (
        <>
          <VerifyIcon verified={false} label={p.verify === "not_found" ? "Chưa xác minh (không tìm thấy trên Crossref)" : "Chưa xác minh"} />
          <button onClick={() => verify(p)} className="text-[12px] text-accent hover:underline">
            Kiểm tra
          </button>
        </>
      )}
    </div>
  );
  const dateOf = (p: Publication) => [p.month, p.year].filter(Boolean).join("/");

  /** Tên công trình: bấm vào để mở bài báo (ưu tiên DOI, sau đó liên kết đã lưu). */
  const titleCell = (p: Publication) => {
    const href = p.doi ? `https://doi.org/${p.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}` : p.url || p.verifyUrl;
    return href ? (
      <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 text-accent hover:underline">
        {p.title}
        <ExternalLink size={13} className="mt-1 shrink-0" />
      </a>
    ) : (
      p.title
    );
  };

  async function attachFile(pub: Publication, file: File) {
    flash("Đang tải file lên…");
    try {
      const up = await uploadPdf(file);
      patch((p) => ({
        ...p,
        publications: p.publications.map((x) => (x.id === pub.id ? { ...x, fileId: up.path, fileName: up.name } : x)),
      }));
      flash("Đã đính kèm file. Bấm “Lưu thay đổi” để lưu vào hồ sơ.");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Tải file thất bại", "danger");
    }
  }

  const fileCell = (p: Publication) => (
    <div className="flex flex-col items-start gap-1">
      {p.fileId ? (
        <a
          href={`/api/files?path=${encodeURIComponent(p.fileId)}`}
          target="_blank"
          rel="noreferrer"
          title={p.fileName}
          className="inline-flex items-center gap-1 text-accent hover:underline"
        >
          <FileText size={14} /> Xem PDF
        </a>
      ) : (
        <span className="text-faint">Chưa có</span>
      )}
      {editing && (
        <label className="cursor-pointer text-[12px] text-accent hover:underline">
          {p.fileId ? "Thay file" : "Đính kèm PDF"}
          <input
            type="file"
            accept=".pdf,application/pdf"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && attachFile(p, e.target.files[0])}
          />
        </label>
      )}
    </div>
  );

  const quartileCell = (p: Publication) =>
    p.quartile ? (
      <div title={[p.quartileField, p.quartileYear && `SJR ${p.quartileYear}`, p.quartileSource === "manual" ? "nhập thủ công" : "SCImago"].filter(Boolean).join(" · ")}>
        <Badge tone={p.quartile === "Q1" ? "success" : p.quartile === "Q2" ? "accent" : p.quartile === "Q3" ? "warning" : "neutral"}>{p.quartile}</Badge>
        {p.quartileField && <p className="mt-1 max-w-[140px] text-[11px] leading-tight text-faint">{p.quartileField}</p>}
      </div>
    ) : (
      <span className="text-faint">—</span>
    );

  const pubColumns =
    pubTab === "journal"
      ? [
          { label: "TT", render: (_: Publication, i: number) => i + 1, className: "w-12" },
          { label: "Tên công trình", render: titleCell },
          { label: "Tác giả", render: (r: Publication) => r.authors || "—" },
          { label: "Năm", render: (r: Publication) => dateOf(r) || "—" },
          { label: "ISSN", render: (r: Publication) => r.issn || "—" },
          { label: "Tên tạp chí", render: (r: Publication) => r.venue || "—" },
          { label: "Q (SJR)", render: quartileCell },
          { label: "File PDF", render: fileCell },
          { label: "Xác minh", render: verifyCell },
        ]
      : pubTab === "conference"
        ? [
            { label: "Hình thức", render: (r: Publication) => r.form },
            { label: "Tên nghiên cứu", render: titleCell },
            { label: "Năm", render: (r: Publication) => dateOf(r) || "—" },
            { label: "Địa điểm", render: (r: Publication) => r.venue || "—" },
            { label: "Thông tin khác", render: (r: Publication) => r.note || "—" },
            { label: "Q (SJR)", render: quartileCell },
            { label: "File PDF", render: fileCell },
            { label: "Xác minh", render: verifyCell },
          ]
        : [
            { label: "Tên giáo trình", render: titleCell },
            { label: "Năm xuất bản", render: (r: Publication) => dateOf(r) || "—" },
            { label: "Nơi xuất bản", render: (r: Publication) => r.venue || "—" },
            { label: "Thông tin khác", render: (r: Publication) => r.note || "—" },
            { label: "File PDF", render: fileCell },
          ];

  const publicationsTab = (
    <div>
      <Tabs
        value={pubTab}
        onChange={(v) => setPubTab(v as PubKind)}
        tabs={[
          { id: "journal", label: "Bài báo khoa học", count: profile.publications.filter((p) => p.kind === "journal").length },
          { id: "conference", label: "Seminar – Hội thảo", count: profile.publications.filter((p) => p.kind === "conference").length },
          { id: "book", label: "Sách giáo trình", count: profile.publications.filter((p) => p.kind === "book").length },
        ]}
        className="mb-5"
      />
      <div className="relative mb-5">
        <Search size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm kiếm công bố"
          placeholder="Tìm công bố đã lưu bằng tên công trình, tác giả hoặc tên tạp chí"
          className="h-11 w-full rounded-md border border-line-strong bg-bg pr-3 pl-10 text-[14px]"
        />
      </div>
      <RecordTable
        editing={editing}
        rows={pubRows}
        columns={pubColumns}
        onEdit={(r) => setModal({ kind: "publication", record: r })}
        onDelete={(r) => remove("publications", r.id)}
      />
    </div>
  );

  // ---------- Giải thưởng ----------
  const [awardTab, setAwardTab] = useState<Award["kind"]>("kh-cn");
  const awardsTab = (
    <div>
      <Tabs
        value={awardTab}
        onChange={(v) => setAwardTab(v as Award["kind"])}
        tabs={[
          { id: "kh-cn", label: "Giải thưởng Khoa học và Công nghệ", count: profile.awards.filter((a) => a.kind === "kh-cn").length },
          { id: "chuyen-giao", label: "Chuyển giao công nghệ", count: profile.awards.filter((a) => a.kind === "chuyen-giao").length },
        ]}
        className="mb-5"
      />
      <RecordTable
        editing={editing}
        rows={profile.awards.filter((a) => a.kind === awardTab)}
        columns={
          awardTab === "kh-cn"
            ? [
                { label: "Tên giải thưởng", render: (r) => r.name },
                { label: "Nơi cấp", render: (r) => r.issuer || "—" },
                { label: "Năm cấp", render: (r) => r.year || "—" },
                { label: "Nội dung giải thưởng", render: (r) => r.content || "—" },
              ]
            : [
                { label: "Tên công nghệ/giải pháp", render: (r) => r.name },
                { label: "Nơi áp dụng", render: (r) => r.issuer || "—" },
                { label: "Năm chuyển giao", render: (r) => r.year || "—" },
                { label: "Nội dung", render: (r) => r.content || "—" },
              ]
        }
        onEdit={(r) => setModal({ kind: "award", record: r })}
        onDelete={(r) => remove("awards", r.id)}
      />
    </div>
  );

  // ---------- Thông tin bổ sung ----------
  const ex = profile.extra;
  const setExtra = (e: Partial<Profile["extra"]>) => patch((p) => ({ ...p, extra: { ...p.extra, ...e } }));
  const [dirInput, setDirInput] = useState("");
  const toggle = (label: string, on: boolean, change: (v: boolean) => void, locked?: string) => (
    <li className="flex items-center justify-between gap-4 bg-bg px-5 py-3 last:odd:col-span-2">
      <span>
        <span className="block text-[14px]">{label}</span>
        {locked && <span className="mt-0.5 block text-[12px] text-faint">{locked}</span>}
      </span>
      <button
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={!editing || (!!locked && !on)}
        onClick={() => change(!on)}
        className={`relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${on ? "bg-accent" : "bg-line-strong"}`}
      >
        <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </button>
    </li>
  );
  const chips = (list: string[], onRemove: (v: string) => void) => (
    <div className="mt-2 flex flex-wrap gap-2">
      {list.length === 0 && <span className="text-[13px] text-faint">Chưa có</span>}
      {list.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-subtle px-3 py-1 text-[13px]">
          {v}
          {editing && (
            <button aria-label={`Bỏ ${v}`} onClick={() => onRemove(v)} className="text-muted hover:text-danger">
              <X size={13} />
            </button>
          )}
        </span>
      ))}
    </div>
  );
  const extraTab = (
    <div className="space-y-8">
      <div>
        <p className="mb-3 text-[14px] text-muted">
          Tuỳ chỉnh mong muốn của bạn. Quản trị viên dùng thông tin này để kết nối giảng viên với doanh nghiệp và nhà trường.
        </p>
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line">
          {toggle("Đồng ý tìm việc thỉnh giảng", ex.visiting, (v) => setExtra({ visiting: v }))}
          {toggle("Đồng ý tư vấn doanh nghiệp", ex.consulting, (v) => setExtra({ consulting: v }))}
          {toggle("Đồng ý nghiên cứu / tìm đồng đội nghiên cứu chung", ex.research, (v) => setExtra({ research: v }))}
          {toggle(
            "Đồng ý tham gia hội đồng",
            ex.council,
            (v) => setExtra({ council: v }),
            canUse(profile, "council") ? undefined : `Cần học vị tối thiểu: ${DEGREE_LABEL[MIN_DEGREE.council].split(" (")[0]}`,
          )}
          {toggle(
            "Đồng ý làm người hướng dẫn",
            ex.mentor,
            (v) => setExtra({ mentor: v }),
            canUse(profile, "mentor") ? undefined : `Cần học vị tối thiểu: ${DEGREE_LABEL[MIN_DEGREE.mentor].split(" (")[0]}`,
          )}
        </ul>
      </div>

      {ex.visiting && (
        <div>
          <p className="text-[14px] font-medium">Lĩnh vực muốn thỉnh giảng</p>
          {editing && (
            <div className="mt-2 max-w-sm">
              <FieldAdder
                placeholder="+ Thêm lĩnh vực"
                options={TEACHING_FIELDS.filter((f) => !ex.visitingFields.includes(f))}
                onAdd={(v) => !ex.visitingFields.includes(v) && setExtra({ visitingFields: [...ex.visitingFields, v] })}
              />
            </div>
          )}
          {chips(ex.visitingFields, (v) => setExtra({ visitingFields: ex.visitingFields.filter((x) => x !== v) }))}
        </div>
      )}

      {ex.research && (
        <div>
          <p className="text-[14px] font-medium">Hướng nghiên cứu</p>
          {editing && (
            <form
              className="mt-2 flex max-w-lg gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const v = dirInput.trim();
                if (v && !ex.researchDirections.includes(v)) setExtra({ researchDirections: [...ex.researchDirections, v] });
                setDirInput("");
              }}
            >
              <TextInput value={dirInput} onChange={(e) => setDirInput(e.target.value)} placeholder="VD: Học sâu, Năng lượng tái tạo…" />
              <Button variant="primary" type="submit">
                <Plus size={14} /> Thêm
              </Button>
            </form>
          )}
          {chips(ex.researchDirections, (v) => setExtra({ researchDirections: ex.researchDirections.filter((x) => x !== v) }))}
        </div>
      )}

      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[14px] font-medium">Môn học có thể giảng dạy</p>
          {editing && (
            <Button variant="primary" onClick={() => setModal({ kind: "subject" })}>
              <Plus size={14} /> Thêm môn học
            </Button>
          )}
        </div>
        <RecordTable
          editing={editing}
          rows={profile.subjects}
          columns={[
            { label: "Ngành/Chuyên ngành", render: (r) => r.major },
            { label: "Tên môn học", render: (r) => r.name },
            { label: "Mô tả", render: (r) => r.desc || "—" },
          ]}
          onEdit={(r) => setModal({ kind: "subject", record: r })}
          onDelete={(r) => remove("subjects", r.id)}
        />
      </div>
    </div>
  );

  // ---------- Hồ sơ trực tuyến ----------
  const on = profile.online;
  const setOnline = (o: Partial<Profile["online"]>) => patch((p) => ({ ...p, online: { ...p.online, ...o } }));
  const errText = (e: string) =>
    e ? (
      <p role="alert" className="mt-1 text-[12px] text-danger">
        {e.charAt(0).toUpperCase() + e.slice(1)}
      </p>
    ) : null;
  const onlineTab = (
    <div className="max-w-4xl rounded-lg border border-line bg-bg p-6">
      <h3 className="font-display text-[20px] font-semibold">Hồ sơ trực tuyến</h3>
      <p className="mt-1 text-[13px] text-muted">
        Chỉ hiện trên web và trang admin, <b>không xuất ra lý lịch</b>. Chỉ nhận liên kết bắt đầu bằng https://.
      </p>

      {!editing && (
        <div className="mt-5">
          <OnlineLinks online={on} empty="Chưa có liên kết nào. Bấm “Chỉnh sửa” để thêm ORCID, Google Scholar, LinkedIn…" />
          {on.bio && <p className="mt-4 whitespace-pre-wrap rounded-md bg-subtle px-4 py-3 text-[14px]">{on.bio}</p>}
        </div>
      )}

      {editing && (
        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3.5">
          <Field label="ORCID" plain>
            <TextInput
              value={on.orcid}
              placeholder="0000-0000-0000-0000"
              aria-invalid={!!orcidError(on.orcid)}
              onChange={(e) => setOnline({ orcid: e.target.value })}
            />
            {errText(orcidError(on.orcid))}
          </Field>
          {ONLINE_LINKS.map((l) => (
            <Field key={l.key} label={l.label} plain className={l.key === "website" ? "col-span-2" : ""}>
              <TextInput
                value={on[l.key]}
                placeholder={l.placeholder}
                aria-invalid={!!urlError(on[l.key], l.hosts)}
                onChange={(e) => setOnline({ [l.key]: e.target.value })}
              />
              {errText(urlError(on[l.key], l.hosts))}
            </Field>
          ))}

          <div className="col-span-2">
            <div className="flex items-center justify-between">
              <p className="text-[13px] text-muted">Liên kết khác (tối đa {MAX_OTHER_LINKS})</p>
              <Button
                disabled={on.others.length >= MAX_OTHER_LINKS}
                onClick={() => setOnline({ others: [...on.others, { id: uid(), label: "", url: "" }] })}
              >
                <Plus size={14} /> Thêm liên kết
              </Button>
            </div>
            {on.others.length === 0 && <p className="mt-2 text-[13px] text-faint">Ví dụ: Scopus, Publons, YouTube, X (Twitter), Zalo…</p>}
            <ul className="mt-2 space-y-2">
              {on.others.map((o) => (
                <li key={o.id} className="grid grid-cols-[200px_1fr_40px] items-start gap-3">
                  <div>
                    <TextInput
                      value={o.label}
                      placeholder="Tên (VD: Scopus)"
                      onChange={(e) =>
                        setOnline({ others: on.others.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)) })
                      }
                    />
                  </div>
                  <div>
                    <TextInput
                      value={o.url}
                      placeholder="https://"
                      aria-invalid={!!urlError(o.url)}
                      onChange={(e) =>
                        setOnline({ others: on.others.map((x) => (x.id === o.id ? { ...x, url: e.target.value } : x)) })
                      }
                    />
                    {errText(urlError(o.url))}
                  </div>
                  <button
                    type="button"
                    aria-label="Xoá liên kết"
                    onClick={() => setOnline({ others: on.others.filter((x) => x.id !== o.id) })}
                    className="mt-1 rounded p-2 text-muted hover:bg-subtle hover:text-danger"
                  >
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <Field label="Giới thiệu ngắn" className="col-span-2" hint={`${on.bio.length}/${BIO_MAX} ký tự`}>
            <TextArea
              value={on.bio}
              maxLength={BIO_MAX}
              placeholder="Vài dòng giới thiệu về lĩnh vực nghiên cứu, thế mạnh, định hướng của bạn…"
              onChange={(e) => setOnline({ bio: e.target.value })}
            />
          </Field>

          <div className="col-span-2 flex justify-end">
            <Button variant="primary" onClick={save} disabled={saving || !dirty}>
              {saving ? "Đang lưu…" : "Lưu thông tin web"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  // ---------- Modal theo loại ----------
  const renderModal = () => {
    if (!modal) return null;
    const close = () => setModal(null);

    if (modal.kind === "degree") {
      const rec = (modal.record as Degree | undefined) ?? {
        id: uid(), level: "" as DegreeLevel, system: "Chính quy", major: "", institution: "", country: "Việt Nam", year: "", thesis: "",
      };
      const fields: FieldDef<Degree>[] = [
        { key: "level", label: "Bậc học", type: "select", options: levelOptions, required: true, cols: 4 },
        { key: "system", label: "Hệ đào tạo", type: "select", options: SYSTEMS, cols: 4 },
        { key: "year", label: "Năm tốt nghiệp", type: "year", required: true, cols: 4 },
        { key: "major", label: "Ngành/Chuyên ngành", required: true, span: 2 },
        { key: "institution", label: "Nơi đào tạo", required: true, cols: 8 },
        { key: "country", label: "Nước đào tạo", type: "select", options: COUNTRIES, cols: 4 },
        {
          key: "thesis",
          label: (d) => (d.level ? THESIS_LABEL[d.level] : "Tên khóa luận / luận văn / luận án"),
          span: 2,
          hint: (d) => (d.level ? `Chuẩn hoá theo học vị: ${THESIS_LABEL[d.level].replace("Tên ", "")}.` : "Chọn bậc học để chuẩn hoá tên."),
        },
      ];
      return (
        <RecordModal
          title={modal.record ? "Sửa học vị" : "Thêm học vị"}
          fields={fields}
          initial={rec}
          onClose={close}
          onSave={(d) => {
            upsert("degrees", d);
            close();
          }}
        />
      );
    }

    if (modal.kind === "title") {
      const rec = { id: "title", academicTitle: b.academicTitle, academicTitleMajor: b.academicTitleMajor, academicTitleYear: b.academicTitleYear };
      const eligible = rank >= DEGREE_RANK["tien-si"];
      const fields: FieldDef<typeof rec>[] = [
        {
          key: "academicTitle",
          label: "Chức danh khoa học",
          type: "select",
          required: true,
          cols: 8,
          options: [
            { value: "Phó giáo sư", label: "Phó giáo sư", disabled: !eligible },
            { value: "Giáo sư", label: "Giáo sư", disabled: !eligible },
          ],
          hint: eligible ? "" : "Cần có học vị Tiến sĩ trước khi chọn học hàm Phó giáo sư / Giáo sư.",
        },
        { key: "academicTitleYear", label: "Năm phong", type: "year", required: true, cols: 4 },
        { key: "academicTitleMajor", label: "Ngành/Chuyên ngành", span: 2 },
      ];
      return (
        <RecordModal
          title="Học hàm"
          fields={fields}
          initial={rec}
          onClose={close}
          onSave={(d) => {
            setBasic({ academicTitle: d.academicTitle as Profile["basic"]["academicTitle"], academicTitleMajor: d.academicTitleMajor, academicTitleYear: d.academicTitleYear });
            close();
          }}
        />
      );
    }

    if (modal.kind === "language") {
      const rec = (modal.record as Language | undefined) ?? { id: uid(), language: "", level: "", note: "" };
      return (
        <RecordModal
          title={modal.record ? "Sửa ngoại ngữ" : "Thêm ngoại ngữ"}
          fields={[
            { key: "language", label: "Ngôn ngữ", type: "select", options: LANGUAGES, required: true },
            { key: "level", label: "Mức độ thành thạo", type: "select", options: LANGUAGE_LEVELS, required: true },
            { key: "note", label: "Chứng chỉ liên quan (nếu có)", type: "textarea" },
          ]}
          initial={rec}
          onClose={close}
          onSave={(d) => {
            upsert("languages", d);
            close();
          }}
        />
      );
    }

    if (modal.kind === "work") {
      const rec = (modal.record as WorkItem | undefined) ?? { id: uid(), from: "", to: "", unit: "", role: "", desc: "" };
      return (
        <RecordModal
          title={modal.record ? "Sửa quá trình công tác" : "Thêm quá trình công tác"}
          fields={[
            { key: "from", label: "Từ ngày", type: "date", required: true, cols: 4 },
            { key: "to", label: "Đến ngày (trống: hiện nay)", type: "date", min: (d) => d.from || undefined, cols: 4 },
            { key: "role", label: "Chức danh", type: "select", options: WORK_ROLES, required: true, allowOther: true, cols: 4 },
            { key: "unit", label: "Nơi công tác", required: true, span: 2 },
            { key: "desc", label: "Mô tả công việc", type: "textarea", placeholder: "Thêm mô tả công việc của bạn" },
          ]}
          initial={rec}
          onClose={close}
          onSave={(d) => {
            upsert("work", d);
            close();
          }}
        />
      );
    }

    if (modal.kind === "project") {
      const rec = (modal.record as Project | undefined) ?? {
        id: uid(), name: "", startYear: "", endYear: "", level: "", role: "", rank: "", budget: "", budgetUnit: "triệu VND",
      };
      return (
        <RecordModal
          title={modal.record ? "Sửa đề tài" : "Thêm đề tài tham gia"}
          fields={[
            { key: "name", label: "Tên đề tài", required: true, span: 2 },
            { key: "startYear", label: "Năm bắt đầu", type: "year", required: true, cols: 3 },
            {
              key: "endYear",
              label: "Năm nghiệm thu",
              type: "year",
              cols: 3,
              required: (d) => !NO_END_YEAR_RANKS.includes(d.rank),
              hint: (d) =>
                NO_END_YEAR_RANKS.includes(d.rank)
                  ? "Đề tài không đạt/chưa nghiệm thu: không bắt buộc nhập năm nghiệm thu."
                  : "",
            },
            { key: "level", label: "Đề tài cấp", type: "select", options: PROJECT_LEVELS, required: true, cols: 3 },
            { key: "rank", label: "Xếp hạng đề tài", type: "select", options: PROJECT_RANKS, required: true, cols: 3 },
            { key: "role", label: "Chức vụ", type: "select", options: PROJECT_ROLES, required: true, cols: 4 },
            { key: "budget", label: "Kinh phí đề tài", type: "number", cols: 4 },
            { key: "budgetUnit", label: "Đơn vị", type: "select", options: BUDGET_UNITS, cols: 4 },
          ]}
          validate={(d) => {
            const e = projectError(d);
            return e ? e.charAt(0).toUpperCase() + e.slice(1) : "";
          }}
          initial={rec}
          onClose={close}
          onSave={(d) => {
            upsert("projects", d);
            close();
          }}
        />
      );
    }

    if (modal.kind === "award") {
      const rec = (modal.record as Award | undefined) ?? { id: uid(), kind: awardTab, name: "", issuer: "", year: "", content: "" };
      const f: FieldDef<Award>[] = [
        {
          key: "kind",
          label: "Loại",
          type: "select",
          cols: 8,
          required: true,
          options: Object.entries(AWARD_KINDS).map(([value, label]) => ({ value, label })),
        },
        { key: "year", label: (d) => (d.kind === "chuyen-giao" ? "Năm chuyển giao" : "Năm cấp"), type: "year", cols: 4 },
        { key: "name", label: (d) => (d.kind === "chuyen-giao" ? "Tên công nghệ/giải pháp" : "Tên giải thưởng"), required: true, cols: 7 },
        { key: "issuer", label: (d) => (d.kind === "chuyen-giao" ? "Nơi áp dụng" : "Nơi cấp"), cols: 5 },
        { key: "content", label: "Nội dung", type: "textarea", placeholder: "Thêm nội dung của giải thưởng" },
      ];
      return (
        <RecordModal
          title={modal.record ? "Sửa giải thưởng" : "Thêm giải thưởng"}
          fields={f}
          initial={rec}
          onClose={close}
          onSave={(d) => {
            upsert("awards", d);
            setAwardTab(d.kind);
            close();
          }}
        />
      );
    }

    if (modal.kind === "subject") {
      const rec = (modal.record as Subject | undefined) ?? { id: uid(), major: "", name: "", desc: "" };
      return (
        <RecordModal
          title={modal.record ? "Sửa môn học" : "Thêm môn học"}
          fields={[
            { key: "major", label: "Ngành/Chuyên ngành", type: "select", options: TEACHING_FIELDS, required: true, span: 2, allowOther: true },
            { key: "name", label: "Tên môn học", required: true, span: 2 },
            { key: "desc", label: "Mô tả", type: "textarea" },
          ]}
          initial={rec}
          onClose={close}
          onSave={(d) => {
            upsert("subjects", d);
            close();
          }}
        />
      );
    }

    if (modal.kind === "publication") {
      return (
        <PublicationModal
          initial={modal.record as Publication | undefined}
          defaultKind={pubTab}
          me={{ name: profile.basic.fullName, orcid: profile.online.orcid.trim().replace(/^https?:\/\/orcid\.org\//i, "") }}
          onClose={close}
          onSave={(p) => {
            upsert("publications", p);
            setPubTab(p.kind);
            close();
          }}
        />
      );
    }
    return null;
  };

  const addItems: { label: string; kind: string }[] = [
    { label: "Học vị", kind: "degree" },
    { label: "Học hàm", kind: "title" },
    { label: "Ngoại ngữ", kind: "language" },
  ];

  const addAction = () => {
    if (!editing) return null;
    if (tab === "education") {
      return (
        <div ref={addMenuRef} className="relative">
          <Button variant="primary" aria-haspopup="menu" aria-expanded={addMenu} onClick={() => setAddMenu((v) => !v)}>
            <Plus size={14} /> Thêm <ChevronDown size={14} />
          </Button>
          {addMenu && (
            <ul className="absolute right-0 z-20 mt-1 w-44 rounded-md border border-line-strong bg-bg py-1 shadow-lg">
              {addItems.map((i) => (
                <li key={i.kind}>
                  <button
                    className="w-full px-4 py-2 text-left text-[14px] hover:bg-subtle"
                    onClick={() => {
                      setAddMenu(false);
                      setModal({ kind: i.kind });
                    }}
                  >
                    {i.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }
    const map: Partial<Record<TabId, string>> = { work: "work", projects: "project", publications: "publication", awards: "award" };
    const kind = map[tab];
    return kind ? (
      <Button variant="primary" onClick={() => setModal({ kind })}>
        <Plus size={14} /> Thêm
      </Button>
    ) : null;
  };

  const titles: Record<TabId, string> = {
    online: "Hồ sơ trực tuyến",
    basic: "Thông tin cơ bản",
    education: "Quá trình đào tạo",
    work: "Quá trình công tác",
    projects: "Đề tài tham gia",
    publications: "Công bố khoa học",
    awards: "Giải thưởng",
    extra: "Thông tin bổ sung",
  };

  return (
    <div>
      <PageHeader
        title={profile.basic.fullName || "Hồ sơ của tôi"}
        action={
          editing ? (
            <div className="flex gap-2">
              <Button onClick={cancel}>Huỷ</Button>
              <Button variant="primary" onClick={save} disabled={saving || !dirty}>
                {saving ? "Đang lưu…" : "Lưu thay đổi"}
              </Button>
            </div>
          ) : (
            <Button variant="primary" onClick={() => setEditing(true)}>
              <Pencil size={14} /> Chỉnh sửa
            </Button>
          )
        }
      />
      {/* key={tab}: dựng lại khung mỗi lần đổi thẻ để hiệu ứng xuất hiện chạy lại (trước đây chỉ chạy lúc mở trang) */}
      <Reveal key={tab} fast className="mt-7">
        {tab !== "online" && (
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-display text-[22px] font-semibold">{titles[tab]}</h2>
            {addAction()}
          </div>
        )}
        {tab === "basic" && basicTab}
        {tab === "education" && educationTab}
        {tab === "work" && workTab}
        {tab === "projects" && projectsTab}
        {tab === "publications" && publicationsTab}
        {tab === "awards" && awardsTab}
        {tab === "extra" && extraTab}
        {tab === "online" && onlineTab}
      </Reveal>
      {/* Cố định ở góc phải phía dưới khi cuộn; đặt ngoài Reveal để animation không làm lệch position: fixed. */}
      <Button variant="primary" onClick={goNext} className="fixed right-8 bottom-6 z-30 h-10 px-5 shadow-lg">
        Tiếp <ArrowRight size={14} />
      </Button>
      {renderModal()}
      <Modal
        open={pendingTab !== null}
        title="Bạn có thay đổi chưa lưu"
        onClose={() => {
          setPendingTab(null);
          replaceUrl(`${path}?tab=${tab}`);
        }}
        footer={
          <>
            <Button
              onClick={() => {
                setPendingTab(null);
                replaceUrl(`${path}?tab=${tab}`);
              }}
            >
              Ở lại tab này
            </Button>
            <Button
              onClick={() => {
                if (pendingTab) setTab(pendingTab);
                setPendingTab(null);
              }}
            >
              Chuyển tab, chưa lưu
            </Button>
            <Button
              variant="primary"
              disabled={saving}
              onClick={async () => {
                const next = pendingTab;
                if (await persist(profile)) {
                  flash("Đã lưu hồ sơ");
                  if (next) setTab(next);
                }
                setPendingTab(null);
              }}
            >
              {saving ? "Đang lưu…" : "Lưu và chuyển tab"}
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-muted">
          Bạn vừa chỉnh sửa nhưng chưa bấm “Lưu thay đổi”. Nếu chuyển tab mà chưa lưu, thay đổi chỉ được giữ tạm trên trang này và sẽ mất khi bạn tải lại hoặc rời trang.
        </p>
      </Modal>
      <Toast message={toast.msg} tone={toast.tone} />
    </div>
  );
}

// ---------------- Hộp thoại công bố (3 cách thêm) ----------------
function PublicationModal({
  initial,
  defaultKind,
  me,
  onSave,
  onClose,
}: {
  initial?: Publication;
  defaultKind: PubKind;
  me: { name: string; orcid: string };
  onSave: (p: Publication) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Publication>(
    initial ?? {
      id: uid(), kind: defaultKind, form: PUB_FORMS[defaultKind][0], title: "", authors: "", venue: "", issn: "",
      doi: "", year: "", month: "", note: "", verify: "", verifyUrl: "",
    },
  );
  // Thêm mới: mở sẵn tab tìm theo DOI/tên bài (ít phải gõ nhất); "Nhập thủ công" để cuối vì người dùng phải tự điền hết.
  const [mode, setMode] = useState<"manual" | "search" | "upload">(initial ? "manual" : "search");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (p: Partial<Publication>) => setDraft((d) => ({ ...d, ...p }));
  const isBook = draft.kind === "book";

  type Found = {
    title: string; doi: string; url: string; venue: string; issn: string; year: string; month: string; authors: string; affiliations?: string;
  };
  const [results, setResults] = useState<Found[] | null>(null);
  // Chỉ tìm theo MỘT tiêu chí mỗi lần (kết hợp nhiều tiêu chí rất khó ra bài).
  const SEARCH_BY = {
    q: { label: "Tên bài / DOI", field: "Tên bài báo hoặc mã DOI", placeholder: "VD: Deep learning hoặc 10.1038/nature14539" },
    author: { label: "Tên tác giả", field: "Tên tác giả", placeholder: "VD: Nguyen Van A" },
    email: { label: "Email tác giả", field: "Email tác giả", placeholder: "ten@truong.edu.vn" },
    orcid: { label: "ORCID", field: "ORCID tác giả", placeholder: "0000-0000-0000-0000" },
  } as const;
  type SearchBy = keyof typeof SEARCH_BY;
  const [by, setBy] = useState<SearchBy>("q");
  const [term, setTerm] = useState("");

  async function search(over?: { by: SearchBy; term: string }) {
    const key = over?.by ?? by;
    const value = (over?.term ?? term).trim();
    if (key === "email" ? !value : key === "orcid" ? !value : value.length < 3) {
      return setMsg(`Nhập ${SEARCH_BY[key].field.toLowerCase()}${key === "q" || key === "author" ? " (từ 3 ký tự)" : ""}.`);
    }
    setBusy(true);
    setMsg("");
    setResults(null);
    try {
      const qs = new URLSearchParams({ [key]: value });
      const r = await fetch(`/api/papers/search?${qs}`);
      const data = await r.json();
      if (!r.ok) return setMsg(data.error ?? "Không tìm được.");
      setResults(data.results as Found[]);
      if (!data.results.length) setMsg(`${data.note ?? ""} Không tìm thấy bài báo nào. Hãy thử tiêu chí khác (DOI cho kết quả chính xác nhất) hoặc nhập thủ công.`.trim());
      else if (data.note) setMsg(data.note);
    } catch {
      setMsg("Không kết nối được dịch vụ tìm kiếm.");
    } finally {
      setBusy(false);
    }
  }

  function pick(f: Found) {
    set({
      title: f.title,
      authors: f.authors || draft.authors,
      venue: f.venue || draft.venue,
      issn: f.issn || draft.issn,
      doi: f.doi || draft.doi,
      url: f.url || draft.url,
      year: f.year || draft.year,
      month: f.month || draft.month,
      verify: "verified",
      verifyUrl: f.url,
    });
    setMode("manual");
    setMsg("Đã điền thông tin từ bài báo bạn chọn — hãy kiểm tra lại trước khi lưu.");
  }

  // ----- Xếp hạng tạp chí theo SCImago SJR -----
  interface SjrInfo {
    found: boolean;
    usedYear: number;
    loadedYears: number[];
    scimagoUrl: string;
    matchedBy?: "issn" | "title" | null;
    issnValid?: boolean;
    journal: { title: string; sjr: number; best: string; categories: { name: string; q: string }[]; areas: string[] } | null;
  }
  const [sjr, setSjr] = useState<SjrInfo | null>(null);
  const [sjrBusy, setSjrBusy] = useState(false);

  async function lookupQ() {
    if (!draft.issn.trim() && !draft.venue.trim()) {
      return setMsg("Nhập ISSN hoặc tên tạp chí trước khi tra cứu Q.");
    }
    setSjrBusy(true);
    try {
      const qs = new URLSearchParams();
      if (draft.issn.trim()) qs.set("issn", draft.issn.trim());
      if (draft.venue.trim()) qs.set("title", draft.venue.trim());
      if (draft.year) qs.set("year", draft.year);
      const r = await fetch(`/api/sjr/lookup?${qs}`);
      const d = (await r.json()) as SjrInfo & { error?: string };
      if (!r.ok) return setMsg(d.error ?? "Không tra cứu được.");
      setSjr(d);
      if (d.found && d.journal) {
        // Mặc định lấy chuyên ngành có Q cao nhất; người dùng có thể đổi sang đúng lĩnh vực của bài
        const top = [...d.journal.categories].sort((a, b) => a.q.localeCompare(b.q))[0];
        set({
          quartile: (top?.q ?? d.journal.best) as Publication["quartile"],
          quartileField: top?.name ?? "",
          quartileYear: String(d.usedYear),
          quartileSource: "scimago",
        });
      }
    } catch {
      setMsg("Không kết nối được dịch vụ tra cứu.");
    } finally {
      setSjrBusy(false);
    }
  }

  async function attach(file: File) {
    setBusy(true);
    setMsg("Đang tải file PDF lên…");
    try {
      const up = await uploadPdf(file);
      set({ fileId: up.path, fileName: up.name });
      setMsg("Đã đính kèm file PDF.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Tải file thất bại.");
    } finally {
      setBusy(false);
    }
  }

  /** Tải file bài báo: lưu file vào hệ thống và bóc tách thông tin để điền sẵn. */
  async function upload(file: File) {
    setBusy(true);
    setMsg("Đang lưu file và đọc nội dung bài báo…");
    const fd = new FormData();
    fd.set("file", file);
    fd.set("mode", "paper");
    try {
      const isPdf = /\.pdf$/i.test(file.name);
      const [parsed, saved] = await Promise.all([
        fetch("/api/ai/parse", { method: "POST", body: fd }).then(async (r) => ({ ok: r.ok, data: await r.json() })),
        isPdf ? uploadPdf(file).catch((e: Error) => e) : Promise.resolve(null),
      ]);
      const fileInfo = saved && !(saved instanceof Error) ? { fileId: saved.path, fileName: saved.name } : {};
      if (!parsed.ok) {
        set(fileInfo);
        setMode("manual");
        return setMsg(`${parsed.data.error ?? "Không đọc được nội dung"} — bạn có thể nhập tay, file đã được đính kèm.`);
      }
      const d = parsed.data.data as Partial<Publication>;
      const kind = (["journal", "conference", "book"] as const).find((k) => k === d.kind) ?? draft.kind;
      set({
        ...fileInfo,
        kind,
        form: PUB_FORMS[kind][0],
        title: d.title ?? "",
        authors: d.authors ?? "",
        venue: d.venue ?? "",
        issn: d.issn ?? "",
        doi: d.doi ?? "",
        year: String(d.year ?? ""),
        month: String(d.month ?? ""),
      });
      setMode("manual");
      setMsg(
        `${parsed.data.note ? parsed.data.note + ". " : "Đã đọc bài báo. "}Hãy kiểm tra và chỉnh sửa trước khi lưu.` +
          (saved instanceof Error ? ` (Chưa lưu được file PDF: ${saved.message})` : ""),
      );
    } catch {
      setMsg("Lỗi khi tải file.");
    } finally {
      setBusy(false);
    }
  }

  const submit = () => {
    if (!draft.title.trim()) return setMsg("Vui lòng nhập tên công trình.");
    onSave(draft);
  };

  const venueLabel = draft.kind === "journal" ? "Tên tạp chí" : draft.kind === "conference" ? "Địa điểm / Hội thảo" : "Nơi xuất bản";

  return (
    <Modal
      open
      wide
      title={initial ? "Sửa công bố khoa học" : "Thêm công bố khoa học"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" onClick={submit}>
            Lưu
          </Button>
        </>
      }
    >
      {!initial && (
        <Tabs
          className="mb-5"
          value={mode}
          onChange={(v) => setMode(v as typeof mode)}
          tabs={[
            { id: "search", label: "Tìm theo DOI / tên bài" },
            { id: "upload", label: "Tải file bài báo (AI điền)" },
            { id: "manual", label: "Nhập thủ công" },
          ]}
        />
      )}
      {mode === "search" && (
        <div>
          <div role="radiogroup" aria-label="Tìm theo" className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-muted">Tìm theo:</span>
            {(Object.keys(SEARCH_BY) as SearchBy[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={by === k}
                onClick={() => {
                  setBy(k);
                  setTerm("");
                  setResults(null);
                  setMsg("");
                }}
                className={`h-8 rounded-full border px-3.5 text-[13px] transition-colors ${
                  by === k ? "border-accent bg-accent font-medium text-white" : "border-line-strong text-muted hover:text-fg"
                }`}
              >
                {SEARCH_BY[k].label}
              </button>
            ))}
          </div>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <Field label={SEARCH_BY[by].field} hint={by === "email" ? "Tra qua ORCID công khai của tác giả (nếu tác giả đã công khai email)." : undefined}>
              <TextInput
                type={by === "email" ? "email" : "text"}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder={SEARCH_BY[by].placeholder}
                autoFocus
              />
            </Field>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" type="submit" disabled={busy}>
                <Search size={14} /> {busy ? "Đang tìm…" : "Tìm công bố"}
              </Button>
              {me.orcid && (
                <Button
                  disabled={busy}
                  onClick={() => {
                    setBy("orcid");
                    setTerm(me.orcid);
                    search({ by: "orcid", term: me.orcid });
                  }}
                >
                  Bài của tôi (theo ORCID đã khai báo)
                </Button>
              )}
              {me.name && (
                <Button
                  disabled={busy}
                  onClick={() => {
                    setBy("author");
                    setTerm(me.name);
                    search({ by: "author", term: me.name });
                  }}
                >
                  Theo tên của tôi
                </Button>
              )}
            </div>
          </form>
          {results && results.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[13px] text-muted">
                Tìm thấy {results.length} kết quả — chọn đúng bài của bạn (có thể có nhiều bài trùng tên):
              </p>
              <ul className="max-h-72 divide-y divide-line overflow-auto rounded-lg border border-line">
                {results.map((f, i) => (
                  <li key={`${f.doi}-${i}`} className="flex items-start gap-3 px-4 py-3 hover:bg-subtle/60">
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-medium">{f.title}</p>
                      <p className="mt-0.5 truncate text-[12px] text-muted">
                        {[f.authors, f.venue, f.year].filter(Boolean).join(" · ") || "—"}
                      </p>
                      {f.affiliations && <p className="mt-0.5 truncate text-[12px] text-faint">Đơn vị: {f.affiliations}</p>}
                      {f.doi && <p className="mt-0.5 text-[12px] text-faint">DOI: {f.doi}</p>}
                    </div>
                    <Button variant="primary" className="h-8 px-3" onClick={() => pick(f)}>
                      Chọn
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {mode === "upload" && (
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-line-strong bg-subtle px-6 py-10 text-center hover:border-accent">
          <span className="text-[14px] font-medium">{busy ? "Đang xử lý…" : "Chọn file PDF hoặc DOCX của bài báo"}</span>
          <span className="text-[12px] text-faint">AI sẽ đọc và điền sẵn tên, tác giả, tạp chí, năm…</span>
          <input
            type="file"
            accept=".pdf,.docx"
            className="sr-only"
            disabled={busy}
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
      )}
      {msg && <p className="mt-3 text-[13px] text-muted">{msg}</p>}

      {mode === "manual" && (
        <div className="mt-1 grid grid-cols-12 gap-x-4 gap-y-3.5">
          <Field label="Loại công bố" className="col-span-4">
            <SelectInput
              value={draft.kind}
              placeholder="—"
              options={[
                { value: "journal", label: "Bài báo khoa học" },
                { value: "conference", label: "Seminar – Hội thảo" },
                { value: "book", label: "Sách giáo trình" },
              ]}
              onChange={(e) => {
                const kind = (e.target.value || "journal") as PubKind;
                set({ kind, form: PUB_FORMS[kind][0] });
              }}
            />
          </Field>
          <Field label="Hình thức công bố" className="col-span-8">
            <SelectInput value={draft.form} options={PUB_FORMS[draft.kind]} onChange={(e) => set({ form: e.target.value })} />
          </Field>
          <Field label={isBook ? "Tên giáo trình *" : "Tên nghiên cứu *"} className="col-span-12">
            <TextInput value={draft.title} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          {!isBook && (
            <Field label="Tác giả" className="col-span-12">
              <TextInput value={draft.authors} onChange={(e) => set({ authors: e.target.value })} placeholder="Các tác giả cách nhau bằng dấu phẩy" />
            </Field>
          )}
          <Field label={venueLabel} className="col-span-8">
            <TextInput value={draft.venue} onChange={(e) => set({ venue: e.target.value })} />
          </Field>
          <Field label="Tháng" className="col-span-2">
            <SelectInput value={draft.month} placeholder="Tháng" options={Array.from({ length: 12 }, (_, i) => String(i + 1))} onChange={(e) => set({ month: e.target.value })} />
          </Field>
          <Field label="Năm" className="col-span-2">
            <SelectInput value={draft.year} placeholder="Năm" options={YEARS} onChange={(e) => set({ year: e.target.value })} />
          </Field>
          {draft.kind === "journal" && (
            <Field label="ISSN" className="col-span-3">
              <TextInput value={draft.issn} onChange={(e) => set({ issn: e.target.value })} placeholder="XXXX-XXXX" />
            </Field>
          )}
          {draft.kind !== "book" && (
            <Field label="DOI" className={draft.kind === "journal" ? "col-span-5" : "col-span-6"} hint="Tên bài sẽ trở thành liên kết tới bài nghiên cứu.">
              <TextInput value={draft.doi} onChange={(e) => set({ doi: e.target.value })} placeholder="10.xxxx/xxxxx" />
            </Field>
          )}
          <Field label="Liên kết (nếu không có DOI)" className={draft.kind === "journal" ? "col-span-4" : draft.kind === "book" ? "col-span-12" : "col-span-6"}>
            <TextInput value={draft.url ?? ""} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" />
          </Field>
          {draft.kind !== "book" && (
            <div className="col-span-12 rounded-lg border border-line px-4 py-3">
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-medium">Xếp hạng tạp chí (SCImago SJR)</p>
                <div className="flex items-center gap-2">
                  <a
                    href={`https://www.scimagojr.com/journalsearch.php?q=${encodeURIComponent(
                      draft.issn.replace(/[^0-9Xx]/g, "") || draft.venue,
                    )}&tip=${draft.issn.replace(/[^0-9Xx]/g, "") ? "iss" : "jou"}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[12px] text-accent hover:underline"
                  >
                    Mở trên SCImago ↗
                  </a>
                  <Button className="h-8 px-3" onClick={lookupQ} disabled={sjrBusy}>
                    {sjrBusy ? "Đang tra…" : "Tra cứu Q tự động"}
                  </Button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-[150px_1fr_100px] gap-3">
                <Field label="Hạng Q" plain>
                  <SelectInput
                    value={draft.quartile ?? ""}
                    placeholder="Chưa xác định"
                    options={["Q1", "Q2", "Q3", "Q4"]}
                    onChange={(e) =>
                      set({ quartile: e.target.value as Publication["quartile"], quartileSource: "manual", quartileYear: draft.quartileYear || draft.year })
                    }
                  />
                </Field>
                <Field label="Lĩnh vực / chuyên ngành xếp hạng">
                  <TextInput
                    value={draft.quartileField ?? ""}
                    placeholder="VD: Artificial Intelligence"
                    onChange={(e) => set({ quartileField: e.target.value, quartileSource: "manual" })}
                  />
                </Field>
                <Field label="Năm SJR">
                  <TextInput value={draft.quartileYear ?? ""} inputMode="numeric" maxLength={4} onChange={(e) => set({ quartileYear: e.target.value.replace(/\D/g, "") })} />
                </Field>
              </div>
              {sjr && sjr.found && sjr.journal && (
                <div className="mt-3 rounded-md bg-inverse/60 px-3 py-2 text-[13px]">
                  <p>
                    <b>{sjr.journal.title}</b> · SJR {sjr.journal.sjr || "—"} · dữ liệu năm {sjr.usedYear}
                    {sjr.matchedBy && <span className="text-muted"> · khớp theo {sjr.matchedBy === "issn" ? "ISSN" : "tên tạp chí"}</span>}
                  </p>
                  {sjr.matchedBy === "title" && (
                    <p className="mt-1 text-muted">Hãy đối chiếu tên tạp chí ở trên với tạp chí của bài; nhập thêm ISSN để tra chính xác hơn.</p>
                  )}
                  <p className="mt-1 text-muted">Bài thuộc lĩnh vực nào? Bấm để chọn chuyên ngành (mỗi lĩnh vực có hạng Q riêng):</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sjr.journal.categories.length === 0 && <span className="text-faint">Tạp chí không có chuyên ngành chi tiết — dùng hạng tốt nhất {sjr.journal.best}.</span>}
                    {sjr.journal.categories.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() =>
                          set({ quartile: c.q as Publication["quartile"], quartileField: c.name, quartileYear: String(sjr.usedYear), quartileSource: "scimago" })
                        }
                        className={`rounded-full border px-3 py-1 text-[12px] ${
                          draft.quartileField === c.name ? "border-accent bg-accent text-white" : "border-line-strong bg-bg hover:bg-subtle"
                        }`}
                      >
                        {c.name} — {c.q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {sjr && !sjr.found && (
                <p className="mt-3 text-[13px] text-muted">
                  {sjr.loadedYears.length
                    ? `${sjr.issnValid === false ? "ISSN vừa nhập có vẻ gõ sai (chữ số kiểm tra không đúng). " : ""}Không tìm thấy tạp chí trong dữ liệu SJR (${sjr.loadedYears.join(", ")}). Kiểm tra ISSN/tên tạp chí hoặc mở SCImago để tra rồi chọn Q thủ công.`
                    : "Hệ thống chưa được nạp dữ liệu SJR. Hãy mở SCImago để tra theo ISSN/tên tạp chí rồi chọn hạng Q thủ công (nhờ admin nạp dữ liệu để tra tự động)."}
                </p>
              )}
            </div>
          )}
          <div className="col-span-12 rounded-lg border border-dashed border-line-strong bg-subtle/60 px-4 py-3">
            <p className="text-[13px] text-muted">File PDF đính kèm (lưu trên hệ thống để xem lại khi cần)</p>
            <div className="mt-2 flex items-center gap-3">
              {draft.fileId ? (
                <>
                  <a href={`/api/files?path=${encodeURIComponent(draft.fileId)}`} target="_blank" rel="noreferrer" className="text-[14px] text-accent hover:underline">
                    {draft.fileName || "Xem file đã đính kèm"}
                  </a>
                  <button type="button" onClick={() => set({ fileId: "", fileName: "" })} className="text-[12px] text-danger hover:underline">
                    Gỡ file
                  </button>
                </>
              ) : (
                <span className="text-[14px] text-faint">Chưa có file</span>
              )}
              <label className="ml-auto cursor-pointer rounded-md border border-line-strong bg-bg px-3 py-1.5 text-[13px] font-medium hover:bg-subtle">
                {draft.fileId ? "Thay file" : "Chọn file PDF"}
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => e.target.files?.[0] && attach(e.target.files[0])}
                />
              </label>
            </div>
          </div>
          {draft.verify === "verified" && (
            <p className="col-span-12 text-[12px] text-success">✓ Thông tin khớp với bài báo đã chọn trên Crossref.</p>
          )}
          <Field label="Thông tin khác" className="col-span-12">
            <TextArea value={draft.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>
      )}
    </Modal>
  );
}
