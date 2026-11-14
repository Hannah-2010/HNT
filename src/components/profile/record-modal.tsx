"use client";

import { useState, type ReactNode } from "react";
import { DateInput, SearchSelect } from "@/components/ui/inputs";
import { Button, Field, Modal, SelectInput, TextArea, TextInput, type Option } from "@/components/ui/primitives";
import { MONTHS, YEARS } from "@/lib/constants";

export interface FieldDef<T> {
  key: keyof T & string;
  label: string | ((d: T) => string);
  type?: "text" | "select" | "year" | "month" | "textarea" | "date" | "number";
  options?: readonly Option[] | ((d: T) => readonly Option[]);
  /** 1 = nửa hàng (mặc định), 2 = cả hàng. Dùng `cols` nếu cần độ rộng khác. */
  span?: 1 | 2;
  /** Độ rộng theo lưới 12 cột (3 = 1/4, 4 = 1/3, 6 = 1/2, 8 = 2/3, 12 = cả hàng); ưu tiên hơn `span`. Ô chỉ vừa nội dung (năm, tháng, đơn vị…) nên để hẹp. */
  cols?: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 12;
  visible?: (d: T) => boolean;
  required?: boolean | ((d: T) => boolean);
  hint?: string | ((d: T) => string);
  placeholder?: string;
  /** Cho phép chọn "Khác" và tự nhập (chỉ với type select). */
  allowOther?: boolean;
  /** Ngày nhỏ nhất cho type date. */
  min?: (d: T) => string | undefined;
}

// Tailwind cần thấy nguyên tên lớp nên không ghép chuỗi
const COL_SPAN: Record<number, string> = {
  2: "col-span-2",
  3: "col-span-3",
  4: "col-span-4",
  5: "col-span-5",
  6: "col-span-6",
  7: "col-span-7",
  8: "col-span-8",
  9: "col-span-9",
  12: "col-span-12",
};

/** Hộp thoại thêm/sửa một bản ghi, dựng từ danh sách trường (select có tìm kiếm, ngày dd/mm/yyyy). */
export function RecordModal<T extends object>({
  title,
  fields,
  initial,
  onSave,
  onClose,
  top,
  validate,
  saveLabel = "Lưu",
}: {
  title: string;
  fields: FieldDef<T>[];
  initial: T;
  onSave: (value: T) => void;
  onClose: () => void;
  top?: (draft: T, patch: (p: Partial<T>) => void) => ReactNode;
  /** Kiểm tra toàn bản ghi, trả về thông báo lỗi (rỗng = hợp lệ). */
  validate?: (d: T) => string;
  saveLabel?: string;
}) {
  const [draft, setDraft] = useState<T>(initial);
  const [error, setError] = useState("");
  const patch = (p: Partial<T>) => setDraft((d) => ({ ...d, ...p }));
  const val = (k: string) => String((draft as Record<string, unknown>)[k] ?? "");
  const isRequired = (f: FieldDef<T>) => (typeof f.required === "function" ? f.required(draft) : !!f.required);

  function submit() {
    const missing = fields.find((f) => isRequired(f) && (f.visible?.(draft) ?? true) && !val(f.key).trim());
    if (missing) {
      const l = typeof missing.label === "function" ? missing.label(draft) : missing.label;
      setError(`Vui lòng nhập: ${l}`);
      return;
    }
    const custom = validate?.(draft);
    if (custom) {
      setError(custom);
      return;
    }
    onSave(draft);
  }

  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" onClick={submit}>
            {saveLabel}
          </Button>
        </>
      }
    >
      {top?.(draft, patch)}
      <div className="grid grid-cols-12 gap-x-4 gap-y-3.5">
        {fields
          .filter((f) => f.visible?.(draft) ?? true)
          .map((f) => {
            const label = typeof f.label === "function" ? f.label(draft) : f.label;
            const hint = typeof f.hint === "function" ? f.hint(draft) : f.hint;
            const span = COL_SPAN[f.cols ?? (f.span === 2 || f.type === "textarea" ? 12 : 6)];
            const value = val(f.key);
            const set = (v: string) => {
              setError("");
              patch({ [f.key]: v } as Partial<T>);
            };
            const opts = typeof f.options === "function" ? f.options(draft) : (f.options ?? []);
            const plain = opts.every((o) => typeof o === "string");
            let control: ReactNode;
            if (f.type === "select" && (plain || f.allowOther) && opts.length > 6) {
              control = (
                <SearchSelect
                  value={value}
                  onChange={set}
                  options={opts as string[]}
                  allowOther={f.allowOther}
                />
              );
            } else if (f.type === "select") {
              control = <SelectInput value={value} onChange={(e) => set(e.target.value)} options={opts} />;
            } else if (f.type === "year") {
              control = <SelectInput value={value} onChange={(e) => set(e.target.value)} options={YEARS} placeholder="Năm" />;
            } else if (f.type === "month") {
              control = <SelectInput value={value} onChange={(e) => set(e.target.value)} options={MONTHS} placeholder="Tháng" />;
            } else if (f.type === "textarea") {
              control = <TextArea value={value} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />;
            } else if (f.type === "date") {
              control = <DateInput value={value} onChange={set} min={f.min?.(draft)} />;
            } else if (f.type === "number") {
              control = <TextInput type="number" min={0} value={value} onChange={(e) => set(e.target.value)} />;
            } else {
              control = <TextInput value={value} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />;
            }
            const complex = f.type === "select" || f.type === "date";
            return (
              <Field key={f.key} label={`${label}${isRequired(f) ? " *" : ""}`} hint={hint} className={span} plain={complex}>
                {control}
              </Field>
            );
          })}
      </div>
      {error && (
        <p role="alert" className="mt-4 text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
