"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, FileText } from "lucide-react";
import { Badge, Reveal, SelectInput, TextInput, VerifyIcon } from "@/components/ui/primitives";
import { useUrlTab } from "@/components/ui/use-url-tab";
import { OVERVIEW_TABS } from "@/lib/nav-tabs";

interface Bar {
  label: string;
  value: number;
  lecturers?: number;
}
interface Overview {
  year: string;
  totals: { lecturers: number; locked: number; publications: number; verified: number; projects: number };
  byYear: Bar[];
  byQuarter: Bar[];
  byMonth: Bar[];
  byQuartile: Bar[];
  byGroup: Bar[];
}
interface Pub {
  id: string;
  userId: string;
  author: string;
  faculty: string;
  department: string;
  kind: string;
  title: string;
  authors: string;
  venue: string;
  year: string;
  month: string;
  doi: string;
  url: string;
  verify: string;
  fileId: string;
  quartile: string;
  quartileField: string;
  quartileYear: string;
  email: string;
}

const KIND: Record<string, string> = { journal: "Bài báo", conference: "Hội thảo", book: "Sách/Giáo trình" };

/** Biểu đồ cột ngang/dọc bằng SVG thuần, màu theo bảng màu thương hiệu. */
function Columns({ data, height = 190 }: { data: Bar[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 520;
  const pad = { l: 8, r: 8, t: 22, b: 30 };
  const bw = (w - pad.l - pad.r) / data.length;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" role="img" aria-label="Biểu đồ cột">
      {[0.25, 0.5, 0.75, 1].map((t) => (
        <line key={t} x1={pad.l} x2={w - pad.r} y1={pad.t + (height - pad.t - pad.b) * (1 - t)} y2={pad.t + (height - pad.t - pad.b) * (1 - t)} stroke="var(--border)" strokeWidth="1" />
      ))}
      {data.map((d, i) => {
        const h = ((height - pad.t - pad.b) * d.value) / max;
        const x = pad.l + i * bw + bw * 0.18;
        const y = height - pad.b - h;
        return (
          <g key={d.label}>
            <rect x={x} y={y} width={bw * 0.64} height={Math.max(h, d.value ? 2 : 0)} rx="4" fill="var(--accent)" opacity={d.value ? 1 : 0.15} />
            <text x={x + bw * 0.32} y={y - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--fg)">
              {d.value}
            </text>
            <text x={x + bw * 0.32} y={height - 10} textAnchor="middle" fontSize="11" fill="var(--fg-muted)">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function HBars({ data }: { data: Bar[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="py-8 text-center text-[14px] text-muted">Chưa có dữ liệu.</p>;
  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate">{d.label}</span>
            <span className="shrink-0 font-medium">
              {d.value} <span className="font-normal text-faint">· {d.lecturers ?? 0} GV</span>
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-subtle">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function AdminOverview({ faculties }: { faculties: string[] }) {
  const nowYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => String(nowYear - i));
  const [tab] = useUrlTab<"overview" | "publications">(OVERVIEW_TABS);
  const [year, setYear] = useState(String(nowYear));
  const [group, setGroup] = useState<"faculty" | "department">("faculty");
  const [data, setData] = useState<Overview | null>(null);

  const [pubYear, setPubYear] = useState("");
  const [quarter, setQuarter] = useState("");
  const [faculty, setFaculty] = useState("");
  const [kind, setKind] = useState("");
  const [qFilter, setQFilter] = useState("");
  const [kw, setKw] = useState("");
  const [pubs, setPubs] = useState<{ total: number; items: Pub[] } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/admin/overview?year=${year}&group=${group}`)
      .then((r) => r.json())
      .then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [year, group]);

  const pubQs = new URLSearchParams();
  if (pubYear) pubQs.set("year", pubYear);
  if (quarter) pubQs.set("quarter", quarter);
  if (faculty) pubQs.set("faculty", faculty);
  if (kind) pubQs.set("kind", kind);
  if (qFilter) pubQs.set("quartile", qFilter);
  if (kw.trim()) pubQs.set("q", kw.trim());
  const pubKey = pubQs.toString();

  useEffect(() => {
    if (tab !== "publications") return;
    let alive = true;
    const t = setTimeout(() => {
      fetch(`/api/admin/publications?${pubKey}`)
        .then((r) => r.json())
        .then((d) => alive && setPubs(d));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [tab, pubKey]);

  const kpis = data
    ? [
        { label: "Giảng viên", value: data.totals.lecturers },
        { label: "Tài khoản bị khoá", value: data.totals.locked },
        { label: "Công bố khoa học", value: data.totals.publications },
        { label: "Đã xác minh", value: data.totals.verified },
        { label: "Đề tài", value: data.totals.projects },
      ]
    : [];

  return (
    <div>
      {tab === "overview" && (
        <Reveal key="ov" fast className="mt-6">
          <dl className="grid grid-cols-5 gap-px overflow-hidden rounded-lg border border-line bg-line">
            {kpis.map((k) => (
              <div key={k.label} className="bg-bg px-5 py-4">
                <dt className="text-[13px] text-muted">{k.label}</dt>
                <dd className="mt-1 font-display text-[30px] font-semibold leading-none">{k.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 flex items-end gap-3">
            <div className="w-40">
              <p className="mb-1 text-[13px] text-muted">Năm thống kê</p>
              <SelectInput value={year} placeholder="" onChange={(e) => setYear(e.target.value || String(nowYear))} options={years} />
            </div>
            <div className="w-48">
              <p className="mb-1 text-[13px] text-muted">Nhóm theo</p>
              <SelectInput
                value={group}
                placeholder=""
                onChange={(e) => setGroup((e.target.value || "faculty") as typeof group)}
                options={[{ value: "faculty", label: "Khoa" }, { value: "department", label: "Bộ môn" }]}
              />
            </div>
            <a
              href={`/api/admin/report?group=${group}&period=quarter&year=${year}&format=csv`}
              className="ml-auto inline-flex h-10 items-center gap-2 rounded-md border border-line-strong px-3 text-[13px] font-medium hover:bg-subtle"
            >
              <Download size={14} /> Xuất báo cáo (CSV)
            </a>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-5">
            <section className="rounded-lg border border-line p-5">
              <h3 className="font-display text-[16px] font-semibold">Công bố theo năm</h3>
              <p className="mb-2 text-[12px] text-faint">6 năm gần nhất</p>
              {data && <Columns data={data.byYear} />}
            </section>
            <section className="rounded-lg border border-line p-5">
              <h3 className="font-display text-[16px] font-semibold">Công bố theo quý — {year}</h3>
              <p className="mb-2 text-[12px] text-faint">Theo tháng/năm xuất bản</p>
              {data && <Columns data={data.byQuarter} />}
            </section>
            <section className="rounded-lg border border-line p-5">
              <h3 className="font-display text-[16px] font-semibold">Công bố theo tháng — {year}</h3>
              <p className="mb-2 text-[12px] text-faint">&nbsp;</p>
              {data && <Columns data={data.byMonth} />}
            </section>
            <section className="rounded-lg border border-line p-5">
              <h3 className="font-display text-[16px] font-semibold">Công bố theo hạng Q (SCImago SJR) — {year}</h3>
              <p className="mb-2 text-[12px] text-faint">Bài báo/hội thảo; “Chưa xác định” là bài chưa có Q</p>
              {data && <Columns data={data.byQuartile} />}
            </section>
            <section className="rounded-lg border border-line p-5">
              <h3 className="font-display text-[16px] font-semibold">
                Công bố theo {group === "faculty" ? "khoa" : "bộ môn"} — {year}
              </h3>
              <p className="mb-3 text-[12px] text-faint">Sắp xếp giảm dần, kèm số giảng viên</p>
              {data && <HBars data={data.byGroup} />}
            </section>
          </div>
        </Reveal>
      )}

      {tab === "publications" && (
        <Reveal key="pub" fast className="mt-6">
          <div className="grid grid-cols-[1.5fr_0.7fr_0.7fr_1.3fr_0.9fr_0.9fr] gap-3">
            <TextInput value={kw} onChange={(e) => setKw(e.target.value)} placeholder="Tìm tên bài, tác giả, email, đơn vị, tạp chí…" aria-label="Tìm công bố" />
            <SelectInput value={pubYear} onChange={(e) => setPubYear(e.target.value)} placeholder="Mọi năm" options={years} />
            <SelectInput value={quarter} onChange={(e) => setQuarter(e.target.value)} placeholder="Mọi quý" options={["1", "2", "3", "4"].map((q) => ({ value: q, label: `Quý ${q}` }))} />
            <SelectInput value={faculty} onChange={(e) => setFaculty(e.target.value)} placeholder="Mọi khoa" options={faculties} />
            <SelectInput value={kind} onChange={(e) => setKind(e.target.value)} placeholder="Mọi loại" options={Object.entries(KIND).map(([value, label]) => ({ value, label }))} />
            <SelectInput
              value={qFilter}
              onChange={(e) => setQFilter(e.target.value)}
              placeholder="Mọi hạng Q"
              options={[
                { value: "Q1", label: "Q1" }, { value: "Q2", label: "Q2" }, { value: "Q3", label: "Q3" }, { value: "Q4", label: "Q4" },
                { value: "none", label: "Chưa xác định" },
              ]}
            />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-[13px] text-muted">{pubs ? `${pubs.total} công bố${pubs.total > 500 ? " (hiển thị 500 đầu tiên)" : ""}` : "Đang tải…"}</p>
            <a
              href={`/api/admin/publications?${pubKey}${pubKey ? "&" : ""}format=csv`}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong px-3 text-[13px] font-medium hover:bg-subtle"
            >
              <Download size={14} /> Xuất CSV
            </a>
          </div>
          <div className="mt-3 overflow-clip rounded-lg border border-line">
            <table className="w-full min-w-[980px] border-collapse text-left text-[14px]">
              <thead className="sticky top-0 z-[1] bg-subtle shadow-[0_1px_0_var(--color-line)]">
                <tr>
                  {["Tên công trình", "Giảng viên", "Khoa / Bộ môn", "Loại", "Nơi công bố", "Q (SJR)", "Thời gian", "Trạng thái"].map((h) => (
                    <th key={h} className="border-b border-line px-4 py-3 text-[13px] font-semibold text-muted">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pubs && pubs.items.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-muted">
                      Không có công bố phù hợp.
                    </td>
                  </tr>
                )}
                {pubs?.items.map((p) => {
                  const href = p.doi ? `https://doi.org/${p.doi}` : p.url;
                  return (
                    <tr key={`${p.userId}-${p.id}`} className="border-b border-line align-top last:border-0 hover:bg-subtle/60">
                      <td className="px-4 py-3.5">
                        {href ? (
                          <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 text-accent hover:underline">
                            {p.title} <ExternalLink size={13} className="mt-1 shrink-0" />
                          </a>
                        ) : (
                          p.title
                        )}
                        {p.fileId && (
                          <a href={`/api/files?path=${encodeURIComponent(p.fileId)}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
                            <FileText size={12} /> File PDF
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3.5">{p.author}</td>
                      <td className="px-4 py-3.5">
                        {p.faculty || "—"}
                        {p.department && <p className="text-[12px] text-faint">{p.department}</p>}
                      </td>
                      <td className="px-4 py-3.5">{KIND[p.kind] ?? p.kind}</td>
                      <td className="px-4 py-3.5">{p.venue || "—"}</td>
                      <td className="px-4 py-3.5">
                        {p.quartile ? (
                          <span title={[p.quartileField, p.quartileYear && `SJR ${p.quartileYear}`].filter(Boolean).join(" · ")}>
                            <Badge tone={p.quartile === "Q1" ? "success" : p.quartile === "Q2" ? "accent" : p.quartile === "Q3" ? "warning" : "neutral"}>{p.quartile}</Badge>
                            {p.quartileField && <span className="mt-1 block max-w-[130px] text-[11px] leading-tight text-faint">{p.quartileField}</span>}
                          </span>
                        ) : (
                          <span className="text-faint">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">{[p.month, p.year].filter(Boolean).join("/") || "—"}</td>
                      <td className="px-4 py-3.5">
                        <VerifyIcon
                          verified={p.verify === "verified"}
                          label={p.verify === "verified" ? "Đã xác minh" : p.verify === "not_found" ? "Chưa xác minh (không tìm thấy)" : "Chưa xác minh"}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Reveal>
      )}
    </div>
  );
}
