"use client";

import type { ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";

export interface Column<T> {
  label: string;
  render: (row: T, index: number) => ReactNode;
  className?: string;
}

export function RecordTable<T extends { id: string }>({
  columns,
  rows,
  editing,
  onEdit,
  onDelete,
  empty = "Chưa có dữ liệu",
}: {
  columns: Column<T>[];
  rows: T[];
  editing: boolean;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  empty?: string;
}) {
  const showActions = editing && (onEdit || onDelete);
  // Bảng trống: chỉ cho biết bước tiếp theo khi bảng có thể sửa (bảng chỉ đọc của admin thì không)
  const hint = onEdit || onDelete ? (editing ? "Bấm “Thêm” ở góc trên bên phải để bổ sung." : "Bấm “Chỉnh sửa” rồi “Thêm” để bổ sung.") : "";
  return (
    <div className="overflow-clip rounded-lg border border-line">
      <table className="w-full min-w-[720px] border-collapse text-left text-[14px]">
        <thead className="sticky top-0 z-[1] bg-subtle shadow-[0_1px_0_var(--color-line)]">
          <tr>
            {columns.map((c) => (
              <th
                key={c.label}
                className={`border-b border-line px-4 py-3 text-[13px] font-semibold text-muted ${c.className ?? ""}`}
              >
                {c.label}
              </th>
            ))}
            {showActions && <th className="w-24 border-b border-line px-4 py-3" />}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length + (showActions ? 1 : 0)} className="px-4 py-10 text-center text-muted">
                {empty}
                {hint && <span className="mt-1 block text-[13px] text-faint">{hint}</span>}
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr key={row.id} className="border-b border-line align-top last:border-b-0 hover:bg-subtle/60">
                {columns.map((c) => (
                  <td key={c.label} className={`px-4 py-3.5 ${c.className ?? ""}`}>
                    {c.render(row, i)}
                  </td>
                ))}
                {showActions && (
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {onEdit && (
                        <button aria-label="Sửa" onClick={() => onEdit(row)} className="rounded p-1.5 text-muted hover:bg-subtle hover:text-fg">
                          <Pencil size={15} />
                        </button>
                      )}
                      {onDelete && (
                        <button aria-label="Xoá" onClick={() => onDelete(row)} className="rounded p-1.5 text-muted hover:bg-subtle hover:text-danger">
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
