import { redirect } from "next/navigation";
import { SchoolPicker } from "@/components/layout/school-picker";
import { getSchool, listSchools } from "@/lib/schools";
import { demoAllowed, getUser, googleConfigured } from "@/lib/session";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  google_not_configured: "Hệ thống chưa cấu hình đăng nhập Google. Vui lòng liên hệ quản trị viên.",
  invalid_state: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
  token_exchange: "Không xác thực được với Google. Vui lòng thử lại.",
  userinfo: "Không lấy được thông tin tài khoản Google.",
  email_unverified: "Email Google chưa được xác minh.",
  invalid_email: "Email không hợp lệ.",
  demo_admin_blocked: "Tài khoản quản trị không được dùng đăng nhập thử. Hãy đăng nhập bằng Google.",
};

/** Trang đăng nhập bố cục như Facebook: logo + lời giới thiệu bên trái, thẻ trắng nổi bên phải; nền là ảnh của trường (phủ lớp trắng mờ) hoặc xám nhạt. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; school?: string }> }) {
  const user = await getUser();
  if (user) redirect(user.status === "approved" ? "/" : "/pending");
  const { error, school: schoolParam } = await searchParams;
  const google = googleConfigured();
  const demo = demoAllowed();
  const schools = listSchools();
  const school = getSchool(schoolParam);
  const domain = school.domains[0];

  return (
    <div className="relative flex min-h-screen min-w-[1100px] flex-col overflow-hidden bg-subtle">
      {school.cover && (
        <>
          {/* Ảnh nền của trường: phóng to nên làm mờ nhẹ; lớp trắng mờ phía trên giữ giao diện sáng và chữ dễ đọc */}
          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh nền toàn trang, kích thước theo màn hình */}
          <img src={school.cover} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-105 object-cover object-center blur-[2px]" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-bg/92 via-bg/78 to-bg/40" />
        </>
      )}
      <main className="relative flex flex-1 items-center justify-center px-10 py-12">
        <div className="grid w-full max-w-[1040px] grid-cols-[1fr_400px] items-center gap-16">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element -- logo của từng trường có tỉ lệ khác nhau */}
            <img src={school.logo} alt={`Logo ${school.name}`} className="h-[96px] w-auto max-w-[220px] object-contain" />
            <p className="mt-4 font-display text-[22px] font-semibold text-accent-strong">{school.name}</p>
            <h1 className="mt-6 max-w-[540px] font-display text-[34px] leading-[1.2] font-semibold text-fg">
              Lý lịch khoa học của giảng viên, gọn trong một nơi.
            </h1>
          </div>

          <div className="rounded-xl bg-bg p-5 shadow-lg">
            {schools.length > 1 && <SchoolPicker value={school.id} options={schools.map((s) => ({ id: s.id, name: s.name }))} />}

            {error && (
              <p role="alert" className="mb-4 rounded-md border border-[#f3c4c4] bg-[#fdecec] px-4 py-3 text-[14px] text-danger">
                {ERRORS[error] ?? "Đăng nhập không thành công."}
              </p>
            )}

            <a
              href={`/api/auth/google?school=${school.id}`}
              aria-disabled={!google}
              className={`flex h-[52px] items-center justify-center gap-3 rounded-lg text-[17px] font-semibold ${
                google ? "bg-accent text-white hover:bg-accent-strong" : "pointer-events-none bg-subtle text-faint"
              }`}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
                <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
                  <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z" />
                  <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
                </svg>
              </span>
              Đăng nhập bằng Google
            </a>
            {!google && (
              <p className="mt-2 text-[12px] text-faint">
                Chưa cấu hình GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET trong .env.local.
              </p>
            )}

            {demo && (
              <>
                <hr className="my-5 border-line" />
                <form action="/api/auth/demo" method="post">
                  <p className="text-[12px] font-medium text-faint">Đăng nhập thử (chỉ môi trường phát triển)</p>
                  <input type="hidden" name="school" value={school.id} />
                  <input name="name" placeholder="Họ và tên" className="mt-3 h-11 w-full rounded-lg border border-line-strong px-3.5 text-[15px]" />
                  <input name="email" type="email" required placeholder={`email@${domain}`} className="mt-2.5 h-11 w-full rounded-lg border border-line-strong px-3.5 text-[15px]" />
                  <button className="mt-3 h-11 w-full rounded-lg bg-accent text-[15px] font-semibold text-white hover:bg-accent-strong">
                    Vào bằng tài khoản thử
                  </button>
                  <p className="mt-2 text-[12px] text-faint">Email nằm trong ADMIN_EMAILS sẽ có quyền Admin.</p>
                </form>
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="relative px-10 pb-6 text-center text-[13px] text-muted">
        {school.address} · {school.website}
      </footer>
    </div>
  );
}
