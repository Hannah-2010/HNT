"use client";

import { useRouter } from "next/navigation";

/** Ô chọn trường ở trang đăng nhập: đổi trường thì logo/tên ở trang đổi theo. */
export function SchoolPicker({ value, options }: { value: string; options: { id: string; name: string }[] }) {
  const router = useRouter();
  return (
    <div className="mb-4">
      <label htmlFor="school" className="text-[13px] font-medium text-fg">
        Trường của bạn
      </label>
      <select
        id="school"
        value={value}
        onChange={(e) => router.replace(`/login?school=${encodeURIComponent(e.target.value)}`)}
        className="mt-2 h-11 w-full rounded-lg border border-line-strong bg-bg px-3 text-[14px] text-fg"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      <p className="mt-2 text-[12px] text-faint">
        Email của trường sẽ được nhận diện tự động; Gmail cá nhân sẽ dùng trường bạn chọn ở đây.
      </p>
    </div>
  );
}
