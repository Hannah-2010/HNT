"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Search } from "lucide-react";
import { OTHER } from "@/lib/constants";
import { todayIso } from "@/lib/rules";
import { TextInput } from "./primitives";

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");

/** Danh sách chọn có ô tìm kiếm (kính lúp) và mục "Khác" để tự nhập. */
export function SearchSelect({
  value,
  onChange,
  options,
  placeholder = "— Chọn —",
  disabled,
  allowOther,
  otherPlaceholder = "Nhập nội dung khác…",
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  placeholder?: string;
  disabled?: boolean;
  allowOther?: boolean;
  otherPlaceholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [otherMode, setOtherMode] = useState(false);
  const [cursor, setCursor] = useState(0); // mục đang được chọn bằng bàn phím (↑↓ + Enter)
  const root = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const real = options.filter((o) => o !== OTHER);
  const isCustom = allowOther && value !== "" && !real.includes(value);
  const showOther = otherMode || isCustom;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const list = real.filter((o) => fold(o).includes(fold(q.trim())));
  const label = showOther ? OTHER : value;
  const pick = (o: string) => {
    setOtherMode(false);
    onChange(o);
    setOpen(false);
  };
  // Giữ mục đang chọn bằng bàn phím luôn nằm trong vùng nhìn thấy của danh sách
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-i="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor, open]);

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          setQ("");
          setCursor(Math.max(0, real.indexOf(value)));
        }}
        onKeyDown={(e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) {
            e.preventDefault();
            setOpen(true);
            setQ("");
            setCursor(Math.max(0, real.indexOf(value)));
          }
        }}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-md border border-line-strong bg-bg px-3 text-left text-[14px] disabled:border-line disabled:bg-subtle"
      >
        <span className={label ? "truncate" : "truncate text-faint"}>{label || placeholder}</span>
        <ChevronDown size={15} className="shrink-0 text-faint" />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[220px] rounded-md border border-line-strong bg-bg shadow-lg">
          <div className="relative border-b border-line p-2">
            <Search size={14} className="absolute top-1/2 left-4 -translate-y-1/2 text-faint" />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setCursor(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setCursor((c) => Math.min(c + 1, list.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setCursor((c) => Math.max(c - 1, 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (list[cursor] !== undefined) pick(list[cursor]);
                }
              }}
              placeholder="Tìm kiếm nhanh… (↑↓ rồi Enter để chọn)"
              aria-label="Tìm trong danh sách"
              aria-controls={listId}
              aria-activedescendant={list[cursor] !== undefined ? `${listId}-${cursor}` : undefined}
              className="h-9 w-full rounded border border-line bg-bg pr-2 pl-8 text-[13px]"
            />
          </div>
          <ul ref={listRef} id={listId} role="listbox" className="max-h-60 overflow-auto py-1">
            {list.map((o, i) => (
              <li key={o}>
                <button
                  type="button"
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={o === value}
                  data-i={i}
                  tabIndex={-1}
                  onClick={() => pick(o)}
                  onMouseEnter={() => setCursor(i)}
                  className={`w-full px-3 py-2 text-left text-[14px] ${i === cursor ? "bg-subtle" : ""} ${o === value ? "font-medium text-accent" : ""}`}
                >
                  {o}
                </button>
              </li>
            ))}
            {list.length === 0 && !allowOther && <li className="px-3 py-3 text-[13px] text-muted">Không tìm thấy.</li>}
            {allowOther && (
              <li className="border-t border-line">
                <button
                  type="button"
                  onClick={() => {
                    setOtherMode(true);
                    if (!isCustom) onChange("");
                    setOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-[14px] text-accent hover:bg-subtle"
                >
                  {OTHER} (tự nhập)
                </button>
              </li>
            )}
          </ul>
        </div>
      )}

      {showOther && (
        <TextInput
          className="mt-2"
          value={isCustom ? value : value === OTHER ? "" : value}
          disabled={disabled}
          placeholder={otherPlaceholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

const fmt = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

/** Chuẩn hoá "dd/mm/yyyy" → ISO; trả "" nếu chưa đủ hoặc sai. */
function parse(text: string): string {
  const m = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return "";
  const [, d, mo, y] = m;
  const dt = new Date(Number(y), Number(mo) - 1, Number(d));
  if (dt.getFullYear() !== Number(y) || dt.getMonth() !== Number(mo) - 1 || dt.getDate() !== Number(d)) return "";
  return `${y}-${mo}-${d}`;
}

/**
 * Nhập ngày theo thứ tự ngày/tháng/năm, không cho chọn ngày tương lai.
 * Lưu dạng ISO (YYYY-MM-DD); báo lỗi đỏ ngay khi nhập sai.
 */
export function DateInput({
  value,
  onChange,
  disabled,
  max,
  min,
  placeholder = "dd/mm/yyyy",
}: {
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
  max?: string;
  min?: string;
  placeholder?: string;
}) {
  const limit = max ?? todayIso();
  const [text, setText] = useState(fmt(value));
  const [prev, setPrev] = useState(value);
  const picker = useRef<HTMLInputElement>(null);

  if (value !== prev) {
    setPrev(value);
    if (value !== parse(text)) setText(fmt(value));
  }

  const iso = parse(text);
  let error = "";
  if (text && text.length === 10) {
    if (!iso) error = "Ngày không hợp lệ.";
    else if (iso > limit) error = "Không được chọn ngày trong tương lai.";
    else if (min && iso < min) error = "Ngày không được trước ngày bắt đầu/ngày sinh.";
  } else if (text && text.length > 0 && text.length < 10) {
    error = "Nhập đủ ngày/tháng/năm (dd/mm/yyyy).";
  }

  const handle = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    let out = digits;
    if (digits.length > 4) out = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    else if (digits.length > 2) out = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    setText(out);
    const next = parse(out);
    const valid = next && next <= limit && (!min || next >= min) ? next : "";
    setPrev(valid);
    onChange(valid);
  };

  return (
    <div>
      <div className="relative">
        <input
          value={text}
          disabled={disabled}
          inputMode="numeric"
          placeholder={placeholder}
          aria-invalid={!!error}
          onChange={(e) => handle(e.target.value)}
          className={`h-10 w-full rounded-md border bg-bg px-3 pr-10 text-[14px] disabled:bg-subtle ${
            error ? "border-danger" : "border-line-strong disabled:border-line"
          }`}
        />
        {!disabled && (
          <>
            <button
              type="button"
              aria-label="Chọn ngày từ lịch"
              onClick={() => {
                // Một số trình duyệt ném lỗi khi không mở được lịch (vd. trong khung nhúng): bỏ qua, người dùng vẫn gõ tay được
                try {
                  picker.current?.showPicker?.();
                } catch {
                  /* không có lịch hệ thống */
                }
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:bg-subtle"
            >
              <CalendarDays size={16} />
            </button>
            <input
              ref={picker}
              type="date"
              tabIndex={-1}
              aria-hidden
              max={limit}
              min={min}
              value={iso}
              onChange={(e) => e.target.value && handle(fmt(e.target.value))}
              className="pointer-events-none absolute right-2 bottom-0 h-0 w-0 opacity-0"
            />
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-[12px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Thêm nhanh một mục: chọn trong danh sách (có tìm kiếm) hoặc tự nhập mục "Khác". */
export function FieldAdder({
  options,
  onAdd,
  placeholder = "+ Thêm",
  otherPlaceholder = "Khác: tự nhập nội dung rồi bấm Thêm",
}: {
  options: readonly string[];
  onAdd: (v: string) => void;
  placeholder?: string;
  otherPlaceholder?: string;
}) {
  const [text, setText] = useState("");
  const add = () => {
    const v = text.trim();
    if (v) onAdd(v);
    setText("");
  };
  return (
    <div className="space-y-2">
      <SearchSelect value="" options={options} placeholder={placeholder} onChange={(v) => v && onAdd(v)} />
      <div className="flex gap-2">
        <TextInput
          value={text}
          placeholder={otherPlaceholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          onClick={add}
          className="h-10 shrink-0 rounded-md border border-line-strong px-3 text-[13px] font-medium hover:bg-subtle"
        >
          Thêm
        </button>
      </div>
    </div>
  );
}

/** Ô nhập số có kiểm tra độ dài tức thì (SĐT 10 số, CCCD 12 số…). */
export function DigitsInput({
  value,
  onChange,
  disabled,
  validate,
  maxLength,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  validate: (v: string) => string;
  maxLength: number;
  placeholder?: string;
}) {
  const error = value ? validate(value) : "";
  return (
    <div>
      <input
        value={value}
        disabled={disabled}
        inputMode="numeric"
        maxLength={maxLength + 4}
        placeholder={placeholder}
        aria-invalid={!!error}
        onChange={(e) => onChange(e.target.value.replace(/[^\d\s.-]/g, ""))}
        className={`h-10 w-full rounded-md border bg-bg px-3 text-[14px] disabled:bg-subtle ${
          error ? "border-danger" : "border-line-strong disabled:border-line"
        }`}
      />
      {error && (
        <p role="alert" className="mt-1 text-[12px] text-danger">
          {error.charAt(0).toUpperCase() + error.slice(1)}
        </p>
      )}
    </div>
  );
}

/**
 * Ô nhập chữ tự do có danh sách gợi ý thả xuống: gõ đến đâu lọc đến đó, bấm (hoặc ↑↓ + Enter) để chọn.
 * Không bắt buộc chọn — người dùng vẫn nhập được nội dung không có trong gợi ý.
 */
export function SuggestInput({
  value,
  onChange,
  suggest,
  disabled,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  suggest: (q: string) => { name: string; note?: string }[];
  disabled?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const items = suggest(value).filter((s) => s.name !== value);
  const show = open && !disabled && items.length > 0;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
  };

  return (
    <div ref={root} className="relative">
      <TextInput
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={show}
        aria-autocomplete="list"
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setCursor(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          else if (!show) return;
          else if (e.key === "ArrowDown") {
            e.preventDefault();
            setCursor((c) => Math.min(c + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setCursor((c) => Math.max(c - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            pick(items[Math.min(cursor, items.length - 1)].name);
          }
        }}
      />
      {show && (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border border-line-strong bg-bg py-1 shadow-lg">
          {items.map((s, i) => (
            <li key={s.name} role="option" aria-selected={i === cursor}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(s.name)}
                onMouseEnter={() => setCursor(i)}
                className={`flex w-full flex-col items-start px-3 py-2 text-left text-[14px] ${i === cursor ? "bg-subtle" : ""}`}
              >
                <span>{s.name}</span>
                {s.note && <span className="text-[12px] text-faint">{s.note}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
