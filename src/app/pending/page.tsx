import { redirect } from "next/navigation";
import { getUser, schoolOf } from "@/lib/session";

export const dynamic = "force-dynamic";

const COPY = {
  pending: {
    title: "Tài khoản đang chờ kích hoạt",
    body: "Tài khoản của bạn đang ở trạng thái chờ. Vui lòng liên hệ quản trị viên của khoa/trường để được kích hoạt.",
  },
  rejected: {
    title: "Yêu cầu đăng ký đã bị từ chối",
    body: "Quản trị viên đã từ chối tài khoản này. Vui lòng liên hệ đơn vị quản lý để được hỗ trợ.",
  },
  locked: {
    title: "Tài khoản đã bị khoá",
    body: "Tài khoản của bạn hiện đang bị khoá. Vui lòng liên hệ quản trị viên.",
  },
} as const;

export default async function PendingPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.status === "approved") redirect("/");
  const c = COPY[user.status as keyof typeof COPY] ?? COPY.pending;
  const school = schoolOf(user);

  return (
    <div className="relative flex min-h-screen min-w-[1100px] items-center justify-center overflow-hidden bg-sidebar">
      {/* eslint-disable-next-line @next/next/no-img-element -- logo của từng trường có tỉ lệ khác nhau */}
      <img
        src={school.logo}
        alt=""
        aria-hidden
        className="pointer-events-none absolute -right-10 -bottom-16 w-[520px] opacity-[0.07]"
      />
      <div className="relative w-[560px] rounded-lg border border-sidebar-line bg-bg p-12 text-center shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={school.logo} alt={`Logo ${school.name}`} className="mx-auto h-[73px] w-auto" />
        <h1 className="mt-6 font-display text-[26px] font-semibold">{c.title}</h1>
        <p className="mt-3 text-[15px] text-muted">{c.body}</p>
        <p className="mt-5 rounded-md bg-subtle px-4 py-3 text-[14px]">
          Tài khoản: <b>{user.email}</b>
        </p>
        <form action="/api/auth/logout" method="post" className="mt-6">
          <button className="h-10 rounded-md border border-line-strong px-5 text-[14px] font-medium hover:bg-subtle">
            Đăng xuất
          </button>
        </form>
      </div>
    </div>
  );
}
