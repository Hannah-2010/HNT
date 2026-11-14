"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "secondary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: "bg-accent text-white hover:bg-accent-strong",
    secondary: "border border-line-strong bg-bg text-fg hover:bg-subtle",
    ghost: "text-muted hover:bg-subtle hover:text-fg",
    danger: "border border-line-strong bg-bg text-danger hover:bg-subtle",
  };
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md px-3.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
    />
  );
}

/** Fade + trượt lên một lần khi cuộn tới (quy tắc bắt buộc: mọi section đều dùng). */
export function Reveal({
  children,
  className = "",
  delay = 0,
  fast = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  /** Hiệu ứng ngắn (0,25 giây, trượt nhẹ) cho nội dung đổi liên tục như chuyển thẻ; mặc định là hiệu ứng cuộn trang (0,7 giây). */
  fast?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all ease-out motion-reduce:transition-none ${fast ? "duration-[250ms]" : "duration-700"} ${
        shown ? "opacity-100" : `${fast ? "translate-y-2" : "translate-y-6"} opacity-0 motion-reduce:translate-y-0 motion-reduce:opacity-100`
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function Section({
  id,
  eyebrow,
  title,
  action,
  children,
  delay = 0,
}: {
  id?: string;
  eyebrow?: string;
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  delay?: number;
}) {
  return (
    <section id={id} className="py-8">
      {(title || action) && (
        <Reveal delay={delay} className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            {eyebrow && (
              <p className="text-[13px] font-semibold text-faint">{eyebrow}</p>
            )}
            {title && (
              <h2 className="mt-1 font-display text-[22px] font-semibold leading-tight tracking-normal">
                {title}
              </h2>
            )}
          </div>
          {action}
        </Reveal>
      )}
      <Reveal delay={delay + 100}>{children}</Reveal>
    </section>
  );
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <Reveal className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
      <h1 className="font-display text-[32px] font-semibold leading-tight tracking-normal">{title}</h1>
      {action}
    </Reveal>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "success" | "warning" | "danger" | "accent";
  children: ReactNode;
}) {
  const tones = {
    neutral: "bg-subtle text-muted border-line",
    success: "bg-[#e8f5ef] text-success border-[#bfe3d2]",
    warning: "bg-[#fff6e0] text-[#8a5a00] border-[#f1dba3]",
    danger: "bg-[#fdecec] text-danger border-[#f3c4c4]",
    accent: "bg-inverse text-accent border-accent/20",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[12px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // Đưa tiêu điểm vào hộp thoại (bàn phím/trình đọc màn hình đi đúng chỗ), đóng thì trả về nút đã mở nó
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-6 pt-[8vh]" onMouseDown={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`modal-in w-full ${wide ? "max-w-3xl" : "max-w-2xl"} rounded-lg bg-bg shadow-xl outline-none`}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h3 className="font-display text-[18px] font-semibold">{title}</h3>
          <button aria-label="Đóng" onClick={onClose} className="rounded p-1 text-muted hover:bg-subtle">
            <X size={18} />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

const control =
  "h-10 w-full rounded-md border border-line-strong bg-bg px-3 text-[14px] text-fg placeholder:text-faint disabled:bg-subtle disabled:text-fg disabled:opacity-100 disabled:border-line";

export function Field({
  label,
  children,
  className = "",
  hint,
  plain,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  hint?: string;
  /** Dùng thẻ div thay label (cho ô có popover/nút bên trong). */
  plain?: boolean;
}) {
  const Tag = plain ? "div" : "label";
  return (
    <Tag className={`block ${className}`}>
      <span className="mb-1 block text-[13px] text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-faint">{hint}</span>}
    </Tag>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${control} ${props.className ?? ""}`} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={4}
      {...props}
      className={`${control} h-auto py-2 leading-relaxed ${props.className ?? ""}`}
    />
  );
}

export type Option = string | { value: string; label: string; disabled?: boolean };

export function SelectInput({
  options,
  placeholder = "— Chọn —",
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { options: readonly Option[]; placeholder?: string }) {
  return (
    <select {...props} className={`${control} ${props.className ?? ""}`}>
      <option value="">{placeholder}</option>
      {options.map((o) => {
        const v = typeof o === "string" ? { value: o, label: o } : o;
        return (
          <option key={v.value} value={v.value} disabled={"disabled" in v ? v.disabled : false}>
            {v.label}
          </option>
        );
      })}
    </select>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
  className = "",
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={`flex gap-5 border-b border-line ${className}`}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`-mb-px whitespace-nowrap border-b-2 pb-2 text-[13px] transition-colors ${
            value === t.id ? "border-accent font-medium text-fg" : "border-transparent text-muted hover:text-fg"
          }`}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 text-faint">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Toast({ message, tone = "success" }: { message: string; tone?: "success" | "danger" }) {
  if (!message) return null;
  return (
    <div
      role="status"
      key={message}
      className={`toast-in fixed right-6 bottom-20 z-[60] max-w-md rounded-md border px-4 py-3 text-[14px] shadow-lg ${
        tone === "success" ? "border-[#bfe3d2] bg-[#e8f5ef] text-success" : "border-[#f3c4c4] bg-[#fdecec] text-danger"
      }`}
    >
      {message}
    </div>
  );
}

/** Trạng thái xác minh bài báo: chỉ biểu tượng (tick xanh = đã xác minh, chấm than cam = chưa). */
export function VerifyIcon({ verified, label }: { verified: boolean; label: string }) {
  const Icon = verified ? CircleCheck : CircleAlert;
  return (
    <span title={label} role="img" aria-label={label} className={`inline-flex ${verified ? "text-success" : "text-brand-orange"}`}>
      <Icon size={20} />
    </span>
  );
}

/** Thông báo nổi tự tắt sau 3,5 giây; thông báo mới thay thế cái cũ (không bị cái cũ tắt giùm). */
export function useToast() {
  const [toast, setToast] = useState<{ msg: string; tone: "success" | "danger" }>({ msg: "", tone: "success" });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flash = useCallback((msg: string, tone: "success" | "danger" = "success") => {
    clearTimeout(timer.current);
    setToast({ msg, tone });
    timer.current = setTimeout(() => setToast({ msg: "", tone }), 3500);
  }, []);
  return { toast, flash };
}
