"use client";

import { useCallback, useEffect, useState } from "react";
import { Database, Sparkles, Upload, X } from "lucide-react";
import { Badge, Button, SelectInput } from "@/components/ui/primitives";
import { askReauth } from "./reauth";
import { buildShards, detectYear, parseSjr, toIndexRows, yearFromName } from "@/lib/sjr-parse";

type Flash = (m: string, t?: "success" | "danger") => void;

/** Một tệp CSV đã chọn, chờ nạp. */
interface Item {
  id: number;
  name: string;
  /** Năm của dữ liệu: tự nhận từ tiêu đề cột "Total Docs. (YYYY)" hoặc tên tệp; 0 = chưa biết, người dùng phải chọn. */
  year: number;
  parsed: ReturnType<typeof parseSjr>;
  status: "wait" | "run" | "done" | "error";
  note: string;
  done: number;
  total: number;
}

let nextId = 1;

/** Nạp dữ liệu SCImago (SJR) để hệ thống tự xác định Q1–Q4 của tạp chí. Chọn được NHIỀU tệp (nhiều năm) một lượt. */
export function SjrTab({ flash, canAssign }: { flash: Flash; canAssign: boolean }) {
  const nowYear = new Date().getFullYear();
  const [years, setYears] = useState<{ year: number; count: number }[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [assign, setAssign] = useState<{ scanned: number; assigned: number; notFound: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [driver, setDriver] = useState<"r2" | "db">("db");

  const reload = useCallback(async () => {
    const r = await fetch("/api/admin/sjr");
    if (r.ok) {
      const d = (await r.json()) as { years: { year: number; count: number }[]; driver?: "r2" | "db" };
      setYears(d.years);
      if (d.driver) setDriver(d.driver);
    }
  }, []);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/sjr")
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        setYears(d.years ?? []);
        if (d.driver) setDriver(d.driver);
      });
    return () => {
      alive = false;
    };
  }, []);

  const patch = (id: number, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...p } : i)));
  const loaded = new Map(years.map((y) => [y.year, y.count]));

  async function onFiles(files: FileList) {
    setAssign(null);
    const added: Item[] = [];
    for (const f of Array.from(files)) {
      const text = await f.text();
      const parsed = parseSjr(text);
      const year = detectYear(text) || yearFromName(f.name, nowYear + 1);
      added.push({ id: nextId++, name: f.name, year, parsed, status: "wait", note: "", done: 0, total: 0 });
    }
    setItems((cur) => [...cur, ...added]);
  }

  const reauth = (msg: string, flag?: boolean) => {
    if (!(flag && askReauth(msg))) flash(msg, "danger");
  };

  /** Cloudflare R2: dựng sẵn các tệp chỉ mục trong trình duyệt rồi tải thẳng lên R2 (không đi qua máy chủ web). */
  async function importToR2(it: Item): Promise<string | null> {
    const shards = buildShards(it.year, it.parsed.journals);
    const files = Object.entries(shards).map(([name, text]) => ({ name, blob: new Blob([text], { type: "application/json" }) }));
    patch(it.id, { done: 0, total: files.length });
    let done = 0;
    for (let i = 0; i < files.length; i += 200) {
      const batch = files.slice(i, i + 200);
      const r = await fetch("/api/admin/sjr/upload-urls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: it.year, files: batch.map((f) => ({ name: f.name, size: f.blob.size })) }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean; urls?: Record<string, string> };
      if (!r.ok || !d.urls) {
        reauth(d.error ?? "Không xin được quyền tải lên", d.reauth);
        return d.error ?? "Không xin được quyền tải lên";
      }
      const urls = d.urls;
      let next = 0;
      let failed = "";
      await Promise.all(
        Array.from({ length: 8 }, async () => {
          while (!failed) {
            const f = batch[next++];
            if (!f) return;
            let ok = false;
            for (let t = 0; t < 2 && !ok; t++) {
              const up = await fetch(urls[f.name], { method: "PUT", headers: { "Content-Type": "application/json" }, body: f.blob }).catch(() => null);
              ok = !!up?.ok;
            }
            if (!ok) failed = f.name;
            else patch(it.id, { done: ++done });
          }
        }),
      );
      if (failed) return `Tải tệp ${failed} lên R2 thất bại. Kiểm tra cấu hình CORS của bucket rồi thử lại.`;
    }
    const r = await fetch("/api/admin/sjr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year: it.year, done: true, total: it.parsed.journals.length }),
    });
    const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean };
    if (!r.ok) {
      reauth(d.error ?? "Không ghi nhận được dữ liệu", d.reauth);
      return d.error ?? "Không ghi nhận được dữ liệu";
    }
    return null;
  }

  /** Bố cục cũ (Supabase / file cục bộ): gửi từng lô hàng chỉ mục qua máy chủ. */
  async function importToDb(it: Item): Promise<string | null> {
    const all = Object.entries(toIndexRows(it.year, it.parsed.journals));
    const size = 2500;
    patch(it.id, { done: 0, total: all.length });
    for (let i = 0; i < all.length; i += size) {
      const r = await fetch("/api/admin/sjr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: it.year, rows: Object.fromEntries(all.slice(i, i + size)), done: i + size >= all.length, total: it.parsed.journals.length }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean };
      if (!r.ok) {
        reauth(d.error ?? "Nạp dữ liệu thất bại", d.reauth);
        return d.error ?? "Nạp dữ liệu thất bại";
      }
      patch(it.id, { done: Math.min(i + size, all.length) });
    }
    return null;
  }

  const ready = items.filter((i) => i.status !== "done");
  const yearCount = new Map<number, number>();
  for (const i of ready) if (i.year) yearCount.set(i.year, (yearCount.get(i.year) ?? 0) + 1);
  const problem = (i: Item) => (i.parsed.error ? i.parsed.error : !i.year ? "Chọn năm của dữ liệu" : (yearCount.get(i.year) ?? 0) > 1 ? "Trùng năm với tệp khác" : "");
  const canImport = ready.length > 0 && ready.every((i) => !problem(i));

  async function importAll() {
    const todo = ready.filter((i) => i.status !== "run");
    const overwrite = todo.filter((i) => loaded.has(i.year)).map((i) => i.year);
    if (overwrite.length && !window.confirm(`Năm ${overwrite.join(", ")} đã có dữ liệu và sẽ bị THAY THẾ hoàn toàn bằng tệp mới. Tiếp tục?`)) return;
    setBusy(true);
    try {
      let okCount = 0;
      for (const it of todo) {
        patch(it.id, { status: "run", note: "" });
        const err = driver === "r2" ? await importToR2(it) : await importToDb(it);
        if (err) {
          patch(it.id, { status: "error", note: err });
          return; // dừng ngay khi có lỗi: các tệp còn lại giữ nguyên để thử lại
        }
        okCount++;
        patch(it.id, { status: "done" });
        flash(`Đã nạp ${it.parsed.journals.length.toLocaleString("vi-VN")} tạp chí cho năm ${it.year}${driver === "r2" ? " (Cloudflare R2)" : ""}`);
        await reload();
      }
      if (okCount > 1) flash(`Hoàn tất: đã nạp ${okCount} năm dữ liệu SJR`);
      setItems((cur) => cur.filter((i) => i.status !== "done"));
    } finally {
      setBusy(false);
    }
  }

  async function runAssign(force: boolean) {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/sjr/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean; scanned?: number; assigned?: number; notFound?: number };
      if (!r.ok) return reauth(d.error ?? "Không thực hiện được", d.reauth);
      setAssign({ scanned: d.scanned ?? 0, assigned: d.assigned ?? 0, notFound: d.notFound ?? 0 });
      flash(`Đã xác định Q cho ${d.assigned} công bố`);
    } finally {
      setBusy(false);
    }
  }

  /** Nén dữ liệu một năm sang bố cục một-hàng-mỗi-tạp-chí (tiết kiệm dung lượng); chạy từng trang cho đến khi xong. Chỉ dùng ở bố cục cũ. */
  async function compact(y: number) {
    setBusy(true);
    try {
      let after = "";
      let removed = 0;
      let scanned = 0;
      for (;;) {
        const r = await fetch("/api/admin/sjr/compact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ year: y, after, removedSoFar: removed }),
        });
        const d = (await r.json().catch(() => ({}))) as { error?: string; reauth?: boolean; scanned?: number; removed?: number; next?: string | null };
        if (!r.ok) return reauth(d.error ?? "Không nén được dữ liệu", d.reauth);
        removed += d.removed ?? 0;
        scanned += d.scanned ?? 0;
        if (!d.next) break;
        after = d.next;
      }
      flash(removed ? `Đã nén SJR ${y}: xoá ${removed.toLocaleString("vi-VN")} mục thừa (đã quét ${scanned.toLocaleString("vi-VN")})` : `SJR ${y} đã ở dạng gọn, không còn mục thừa`);
      await reload();
    } finally {
      setBusy(false);
    }
  }

  const yearOptions = Array.from({ length: nowYear + 1 - 1999 + 1 }, (_, i) => String(nowYear + 1 - i));
  const latest = years[0]?.year;
  return (
    <div className="max-w-4xl">
      <p className="text-[14px] text-muted">
        Hệ thống xác định Q1–Q4 của tạp chí theo bảng xếp hạng <b>SCImago Journal &amp; Country Rank (SJR)</b>. SCImago chặn tải tự động nên
        admin cần tải tệp dữ liệu <b>mỗi năm một lần</b> rồi nạp vào đây. Có thể chọn <b>nhiều tệp (nhiều năm) cùng lúc</b>.
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-[14px]">
        <li>
          Mở{" "}
          <a href="https://www.scimagojr.com/journalrank.php" target="_blank" rel="noreferrer" className="text-accent hover:underline">
            scimagojr.com/journalrank.php
          </a>
          , chọn năm cần dùng.
        </li>
        <li>Kéo xuống cuối bảng, bấm <b>Download data</b> để tải tệp CSV. Lặp lại cho từng năm bạn muốn nạp.</li>
        <li>Bấm “Chọn tệp CSV” và chọn một hoặc nhiều tệp. Hệ thống tự nhận năm của từng tệp (sửa lại được nếu nhận sai), rồi bấm “Nạp vào hệ thống”.</li>
      </ol>

      <div className="mt-5 flex items-center gap-3">
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-line-strong bg-bg px-4 text-[14px] font-medium hover:bg-subtle">
          <Upload size={15} /> Chọn tệp CSV (có thể chọn nhiều)
          <input
            type="file"
            multiple
            accept=".csv,.txt,text/csv"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              if (e.target.files?.length) void onFiles(e.target.files);
              e.target.value = ""; // cho phép chọn lại đúng tệp đó sau khi gỡ
            }}
          />
        </label>
        {latest && <span className="text-[13px] text-muted">Năm mới nhất đã nạp: {latest}{latest < nowYear - 1 ? ` — có thể nạp thêm ${latest + 1 === nowYear - 1 ? latest + 1 : `${latest + 1}–${nowYear - 1}`}` : ""}</span>}
      </div>

      {items.length > 0 && (
        <div className="mt-4 space-y-3">
          {items.map((it) => {
            const bad = it.status === "wait" || it.status === "error" ? problem(it) : "";
            const first = it.parsed.journals[0];
            return (
              <div key={it.id} className="rounded-lg border border-line p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium">{it.name}</p>
                    {it.parsed.error ? (
                      <p role="alert" className="mt-1 text-[13px] text-danger">
                        {it.parsed.error}
                      </p>
                    ) : (
                      <p className="mt-1 text-[13px] text-muted">
                        Đọc được <b>{it.parsed.journals.length.toLocaleString("vi-VN")}</b> tạp chí
                        {first && (
                          <>
                            {" "}
                            · ví dụ: {first.title} ({first.issn[0] ?? "không ISSN"}, {first.best || "—"})
                          </>
                        )}
                      </p>
                    )}
                  </div>
                  {!it.parsed.error && (
                    <div className="w-32 shrink-0">
                      <SelectInput
                        value={it.year ? String(it.year) : ""}
                        placeholder="Chọn năm"
                        disabled={busy || it.status === "run"}
                        onChange={(e) => patch(it.id, { year: Number(e.target.value) || 0 })}
                        options={yearOptions}
                      />
                    </div>
                  )}
                  <Button className="h-9 px-2" disabled={busy && it.status === "run"} aria-label={`Bỏ tệp ${it.name}`} onClick={() => setItems((cur) => cur.filter((x) => x.id !== it.id))}>
                    <X size={14} />
                  </Button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                  {it.year > 0 && loaded.has(it.year) && it.status !== "done" && (
                    <Badge tone="warning">Năm {it.year} đã có {loaded.get(it.year)!.toLocaleString("vi-VN")} mục — sẽ bị thay thế</Badge>
                  )}
                  {bad && !it.parsed.error && <span className="text-danger">{bad}</span>}
                  {it.status === "run" && (
                    <span className="text-muted">
                      Đang nạp… {it.done.toLocaleString("vi-VN")}/{it.total.toLocaleString("vi-VN")}
                    </span>
                  )}
                  {it.status === "error" && it.note && <span className="text-danger">Lỗi: {it.note}</span>}
                </div>
              </div>
            );
          })}
          <div className="flex items-center gap-3">
            <Button variant="primary" onClick={importAll} disabled={busy || !canImport}>
              <Database size={14} /> {busy ? "Đang nạp…" : `Nạp vào hệ thống (${ready.length} tệp)`}
            </Button>
            {!busy && (
              <Button onClick={() => setItems([])}>Bỏ hết</Button>
            )}
          </div>
        </div>
      )}

      <h3 className="mt-8 font-display text-[17px] font-semibold">Dữ liệu đã nạp</h3>
      {years.length === 0 ? (
        <p className="mt-2 text-[14px] text-muted">Chưa có dữ liệu SJR. Khi chưa nạp, giảng viên vẫn có thể nhập Q thủ công kèm liên kết tra cứu SCImago.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap items-center gap-2">
          {years.map((y) => (
            <li key={y.year} className="flex items-center gap-1.5">
              <Badge tone="success">
                SJR {y.year} · {y.count.toLocaleString("vi-VN")} mục
              </Badge>
              {driver === "db" && (
                <Button className="h-7 px-2 text-[12px]" disabled={busy} title="Gộp các mục trùng của cùng một tạp chí để tiết kiệm dung lượng (an toàn, chạy lại được)" onClick={() => compact(y.year)}>
                  Nén
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canAssign && (
        <>
          <h3 className="mt-8 font-display text-[17px] font-semibold">Xác định Q cho các công bố đã có</h3>
          <p className="mt-1 text-[14px] text-muted">
            Quét bài báo/hội thảo có ISSN hoặc tên tạp chí và điền Q1–Q4 theo dữ liệu đã nạp (ưu tiên năm công bố). Kết quả cập nhật ngay vào thống kê.
            Bài do giảng viên tự chọn Q thủ công không bị ghi đè.
          </p>
          <div className="mt-3 flex items-center gap-3">
            <Button variant="primary" disabled={busy || years.length === 0} onClick={() => runAssign(false)}>
              <Sparkles size={14} /> Xác định Q cho bài chưa có
            </Button>
            <Button disabled={busy || years.length === 0} onClick={() => runAssign(true)}>
              Cập nhật lại tất cả bài tự động
            </Button>
          </div>
          {assign && (
            <p className="mt-3 text-[14px]">
              Đã quét <b>{assign.scanned}</b> công bố · gán Q cho <b>{assign.assigned}</b> · không tìm thấy trong SJR <b>{assign.notFound}</b>.
            </p>
          )}
        </>
      )}
    </div>
  );
}
