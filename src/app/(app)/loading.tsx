/** Khung xương hiện ngay khi chuyển trang (thay cho màn hình trắng lúc máy chủ đang đọc dữ liệu). */
export default function Loading() {
  const bar = (w: string, h = "h-4") => <div className={`${h} ${w} rounded bg-subtle motion-safe:animate-pulse`} />;
  return (
    <div aria-busy="true" aria-label="Đang tải">
      <div className="flex items-center justify-between border-b border-line pb-6">
        {bar("w-72", "h-9")}
        {bar("w-32", "h-10")}
      </div>
      <div className="mt-8 grid grid-cols-4 gap-px overflow-hidden rounded-lg border border-line bg-line">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-3 bg-bg px-6 py-5">
            {bar("w-20", "h-3")}
            {bar("w-12", "h-8")}
          </div>
        ))}
      </div>
      <div className="mt-8 space-y-3 rounded-lg border border-line p-5">
        {bar("w-1/2")}
        {bar("w-2/3")}
        {bar("w-1/3")}
        {bar("w-3/5")}
      </div>
    </div>
  );
}
