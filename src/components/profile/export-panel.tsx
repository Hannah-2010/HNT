"use client";

import { useState } from "react";
import { FileDown, FileText } from "lucide-react";
import { Reveal } from "@/components/ui/primitives";
import type { Profile } from "@/lib/types";

/** Khung xem trước: nhúng chính file PDF sẽ được tải về nên luôn khớp 100% với bản xuất. */
export function PdfPreview({ qs, className = "" }: { qs: string; className?: string }) {
  return (
    <iframe
      key={qs}
      title="Xem trước Lý lịch khoa học"
      src={`/api/export?${qs}&format=pdf&inline=1#toolbar=0&navpanes=0&view=FitH`}
      className={`w-full rounded-md border border-line bg-white ${className}`}
    />
  );
}

export function ExportPanel({ profile, targetId }: { profile: Profile; targetId?: string }) {
  const [mode, setMode] = useState<"form" | "extended">("form");
  const [books, setBooks] = useState(true);
  const [awards, setAwards] = useState(true);

  const counts = {
    papers: profile.publications.filter((x) => x.kind !== "book").length,
    books: profile.publications.filter((x) => x.kind === "book").length,
    awards: profile.awards.length,
  };
  const useBooks = mode === "extended" && books;
  const useAwards = mode === "extended" && awards;
  const qs = `books=${useBooks ? 1 : 0}&awards=${useAwards ? 1 : 0}${targetId ? `&userId=${targetId}` : ""}`;

  const option = (id: "form" | "extended", title: string, desc: string) => (
    <label
      className={`flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors ${
        mode === id ? "border-accent bg-inverse/60" : "border-line hover:bg-subtle"
      }`}
    >
      <input type="radio" name="mode" checked={mode === id} onChange={() => setMode(id)} className="mt-1 accent-[var(--accent)]" />
      <span>
        <span className="block text-[15px] font-medium">{title}</span>
        <span className="mt-1 block text-[13px] text-muted">{desc}</span>
      </span>
    </label>
  );

  return (
    <div className="mt-8 grid grid-cols-[320px_minmax(0,1fr)] items-start gap-8">
      {/* Cột trái: chọn loại xuất — cố định khi cuộn để xem thay đổi ở bản xem trước bên phải */}
      <Reveal delay={100} className="no-print sticky top-6">
        <p className="mb-3 text-[13px] font-semibold text-faint">1. Chọn loại export</p>
        <div className="space-y-3">
          {option("form", "Xuất theo form mẫu", `Mục I–IV theo mẫu Phụ lục III (${counts.papers} công trình khoa học).`)}
          {option("extended", "Xuất mở rộng (thêm mục V)", "Thêm giáo trình/sách và giải thưởng vào mục V.")}
        </div>

        {mode === "extended" && (
          <div className="mt-3 space-y-2 rounded-lg border border-line px-4 py-3 text-[14px]">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={books} onChange={(e) => setBooks(e.target.checked)} className="accent-[var(--accent)]" />
              Giáo trình, sách ({counts.books})
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={awards} onChange={(e) => setAwards(e.target.checked)} className="accent-[var(--accent)]" />
              Giải thưởng KH&amp;CN, chuyển giao CN ({counts.awards})
            </label>
          </div>
        )}

        <p className="mt-6 mb-3 text-[13px] font-semibold text-faint">Tải về</p>
        <div className="flex flex-col gap-2">
          <a
            href={`/api/export?${qs}&format=pdf`}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-accent px-5 text-[14px] font-medium text-white hover:opacity-90"
          >
            <FileDown size={16} /> Tải file PDF
          </a>
          <a
            href={`/api/export?${qs}&format=docx`}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-line-strong bg-bg px-5 text-[14px] font-medium hover:bg-subtle"
          >
            <FileText size={16} /> Tải file Word (.docx)
          </a>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          Bản xem trước bên phải chính là file PDF sẽ tải về, trình bày theo mẫu Phụ lục III (Times New Roman 12pt).
        </p>
      </Reveal>

      {/* Cột phải: xem trước chiếm diện tích lớn hơn */}
      <Reveal delay={200}>
        <p className="no-print mb-3 text-[13px] font-semibold text-faint">2. Bản xem trước (A4)</p>
        <div className="print-area rounded-lg bg-subtle p-3">
          <PdfPreview qs={qs} className="h-[1080px]" />
        </div>
      </Reveal>
    </div>
  );
}
