"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2, Sparkles, X } from "lucide-react";
import { Badge, Button, Reveal, TextInput } from "@/components/ui/primitives";
import { normalizeParsed } from "@/lib/parsed";
import { validateProfile } from "@/lib/rules";
import type { Basic, Profile } from "@/lib/types";

type Parsed = ReturnType<typeof normalizeParsed>;
type ListKey = "degrees" | "languages" | "work" | "projects" | "publications" | "awards";

const BASIC_LABELS: Partial<Record<keyof Basic, string>> = {
  fullName: "Họ và tên", gender: "Giới tính", birthDate: "Ngày sinh", birthPlace: "Nơi sinh", hometown: "Quê quán",
  ethnicity: "Dân tộc", position: "Chức vụ", faculty: "Khoa", department: "Bộ môn", workUnit: "Đơn vị công tác",
  address: "Địa chỉ", phoneMobile: "Di động", phoneOffice: "Điện thoại CQ", email: "Email", citizenId: "CCCD",
  academicTitle: "Chức danh khoa học", academicTitleYear: "Năm bổ nhiệm",
};

const LIST_LABELS: Record<ListKey, string> = {
  degrees: "Quá trình đào tạo", languages: "Ngoại ngữ", work: "Quá trình công tác",
  projects: "Đề tài", publications: "Công bố khoa học", awards: "Giải thưởng",
};

const summary: Record<ListKey, (x: never) => string> = {
  degrees: (d: { level: string; major: string; year: string }) => `${d.level} · ${d.major} · ${d.year}`,
  languages: (l: { language: string; level: string }) => `${l.language} · ${l.level}`,
  work: (w: { from: string; to: string; unit: string }) => `${w.from} → ${w.to || "nay"} · ${w.unit}`,
  projects: (p: { name: string; startYear: string; endYear: string }) => `${p.name} (${p.startYear}–${p.endYear})`,
  publications: (p: { title: string; year: string }) => `${p.title} (${p.year})`,
  awards: (a: { name: string; year: string }) => `${a.name} (${a.year})`,
} as never;

export function CvImport() {
  const [stage, setStage] = useState<"idle" | "parsing" | "review" | "done">("idle");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [use, setUse] = useState<Record<string, boolean>>({});
  const [drag, setDrag] = useState(false);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function handle(file: File) {
    setError("");
    setNote("");
    setFileName(file.name);
    setStage("parsing");
    const fd = new FormData();
    fd.set("file", file);
    fd.set("mode", "cv");
    try {
      const r = await fetch("/api/ai/parse", { method: "POST", body: fd });
      const data = await r.json();
      if (!r.ok) {
        setError(data.error ?? "Không bóc tách được file");
        setStage("idle");
        return;
      }
      const p = normalizeParsed(data.data);
      setParsed(p);
      setNote(data.note ?? "");
      setUse({ basic: true, degrees: true, languages: true, work: true, projects: true, publications: true, awards: true });
      setStage("review");
    } catch {
      setError("Mất kết nối khi tải file");
      setStage("idle");
    }
  }

  async function apply() {
    if (!parsed) return;
    setSaving(true);
    setError("");
    try {
      const curRes = await fetch("/api/profile");
      if (!curRes.ok) {
        setError(curRes.status === 401 ? "Phiên đăng nhập đã hết hạn. Hãy tải lại trang và đăng nhập lại; kết quả bóc tách sẽ mất." : "Không đọc được hồ sơ hiện tại, vui lòng thử lại.");
        return;
      }
      const cur = ((await curRes.json()) as { profile: Profile }).profile;
      const next: Profile = {
        ...cur,
        basic: { ...cur.basic, ...(use.basic ? parsed.basic : {}), email: cur.basic.email },
        degrees: [...cur.degrees, ...(use.degrees ? parsed.degrees : [])],
        languages: [...cur.languages, ...(use.languages ? parsed.languages : [])],
        work: [...cur.work, ...(use.work ? parsed.work : [])],
        projects: [...cur.projects, ...(use.projects ? parsed.projects : [])],
        publications: [...cur.publications, ...(use.publications ? parsed.publications : [])],
        awards: [...cur.awards, ...(use.awards ? parsed.awards : [])],
      };
      const errs = validateProfile(next);
      if (errs.length) {
        setError(`${errs.join(" ")} Hãy bỏ chọn mục liên quan hoặc bổ sung học vị Tiến sĩ rồi thử lại.`);
        return;
      }
      const r = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!r.ok) {
        setError(((await r.json()) as { error?: string }).error ?? "Không lưu được");
        return;
      }
      setStage("done");
    } catch {
      setError("Mất kết nối khi lưu, kết quả bóc tách vẫn còn trên trang. Kiểm tra mạng rồi bấm lại “Thêm vào hồ sơ”.");
    } finally {
      setSaving(false);
    }
  }

  const removeItem = (k: ListKey, i: number) =>
    setParsed((p) => (p ? { ...p, [k]: (p[k] as unknown[]).filter((_, idx) => idx !== i) } : p));
  const setBasicField = (k: keyof Basic, v: string) =>
    setParsed((p) => (p ? { ...p, basic: { ...p.basic, [k]: v } } : p));

  if (stage === "done") {
    return (
      <Reveal className="mt-10 max-w-2xl rounded-lg border border-[#bfe3d2] bg-[#e8f5ef] p-8">
        <CheckCircle2 className="text-success" />
        <h2 className="mt-3 font-display text-[22px] font-semibold">Đã thêm thông tin vào hồ sơ</h2>
        <p className="mt-2 text-[14px] text-muted">Hãy kiểm tra lại từng mục trong hồ sơ. Các bài báo chưa có file có thể tải lên để hệ thống điền chi tiết.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/ho-so" className="inline-flex h-10 items-center rounded-md bg-accent px-4 text-[14px] font-medium text-white">
            Xem hồ sơ
          </Link>
          <Link href="/ho-so?tab=publications&add=publication" className="inline-flex h-10 items-center rounded-md border border-line-strong bg-bg px-4 text-[14px] font-medium">
            Tải file các bài báo đã ghi trong CV
          </Link>
        </div>
      </Reveal>
    );
  }

  return (
    <div className="mt-8 max-w-4xl">
      {stage !== "review" && (
        <Reveal delay={100}>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files[0];
              if (f) handle(f);
            }}
            onClick={() => stage === "idle" && input.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
            className={`flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed px-8 py-16 text-center transition-colors ${
              drag ? "border-accent bg-inverse" : "border-line-strong bg-subtle/50 hover:border-accent"
            }`}
          >
            {stage === "parsing" ? (
              <>
                <Loader2 className="animate-spin text-accent" size={32} />
                <p className="text-[15px] font-medium">AI đang đọc “{fileName}”…</p>
                <p className="text-[13px] text-muted">Có thể mất 10–30 giây.</p>
              </>
            ) : (
              <>
                <FileUp className="text-accent" size={32} />
                <p className="text-[16px] font-medium">Kéo thả file CV / Lý lịch khoa học vào đây</p>
                <p className="text-[13px] text-muted">hoặc bấm để chọn · PDF, DOCX · tối đa 15MB</p>
              </>
            )}
            <input
              ref={input}
              type="file"
              accept=".pdf,.docx"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && handle(e.target.files[0])}
            />
          </div>
          {error && (
            <p role="alert" className="mt-4 rounded-md border border-[#f3c4c4] bg-[#fdecec] px-4 py-3 text-[14px] text-danger">
              {error}
            </p>
          )}
        </Reveal>
      )}

      {stage === "review" && parsed && (
        <Reveal>
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-accent" />
            <p className="text-[15px] font-medium">Kết quả bóc tách từ “{fileName}”</p>
            {note && <Badge tone="warning">{note}</Badge>}
          </div>
          <p className="mt-1 text-[13px] text-muted">
            Xem, chỉnh sửa và bỏ chọn những phần chưa đúng trước khi thêm vào hồ sơ. Dữ liệu chỉ được lưu khi bạn bấm “Thêm vào hồ sơ”.
          </p>

          <div className="mt-6 space-y-5">
            <section className="rounded-lg border border-line">
              <label className="flex items-center gap-3 border-b border-line bg-subtle px-5 py-3 text-[14px] font-medium">
                <input type="checkbox" checked={!!use.basic} onChange={(e) => setUse({ ...use, basic: e.target.checked })} className="accent-[var(--accent)]" />
                Thông tin cơ bản
              </label>
              <div className="grid grid-cols-2 gap-x-5 gap-y-3 p-5">
                {Object.keys(parsed.basic).length === 0 && <p className="col-span-2 text-[13px] text-muted">Không nhận diện được thông tin cơ bản.</p>}
                {(Object.keys(parsed.basic) as (keyof Basic)[]).map((k) => (
                  <label key={k} className="block">
                    <span className="mb-1 block text-[12px] text-muted">{BASIC_LABELS[k] ?? k}</span>
                    <TextInput value={String(parsed.basic[k] ?? "")} onChange={(e) => setBasicField(k, e.target.value)} />
                  </label>
                ))}
              </div>
            </section>

            {(Object.keys(LIST_LABELS) as ListKey[]).map((k) => (
              <section key={k} className="rounded-lg border border-line">
                <label className="flex items-center gap-3 border-b border-line bg-subtle px-5 py-3 text-[14px] font-medium">
                  <input type="checkbox" checked={!!use[k]} onChange={(e) => setUse({ ...use, [k]: e.target.checked })} className="accent-[var(--accent)]" />
                  {LIST_LABELS[k]} <span className="text-faint">({parsed[k].length})</span>
                </label>
                {parsed[k].length === 0 ? (
                  <p className="px-5 py-4 text-[13px] text-muted">Không có dữ liệu.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {(parsed[k] as unknown[]).map((item, i) => (
                      <li key={i} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                        <span className="flex-1">{summary[k](item as never)}</span>
                        <button aria-label="Bỏ mục này" onClick={() => removeItem(k, i)} className="rounded p-1 text-muted hover:bg-subtle hover:text-danger">
                          <X size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {error && (
            <p role="alert" className="mt-5 rounded-md border border-[#f3c4c4] bg-[#fdecec] px-4 py-3 text-[14px] text-danger">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="primary" onClick={apply} disabled={saving} className="h-11 px-5">
              {saving ? "Đang lưu…" : "Thêm vào hồ sơ"}
            </Button>
            <Button onClick={() => setStage("idle")} className="h-11">
              Chọn file khác
            </Button>
            <Link
              href="/ho-so?tab=publications&add=publication"
              className="ml-auto inline-flex h-11 items-center rounded-md border border-line-strong bg-bg px-4 text-[13px] font-medium hover:bg-subtle"
            >
              Tải file bài báo trong CV →
            </Link>
          </div>
        </Reveal>
      )}
    </div>
  );
}
