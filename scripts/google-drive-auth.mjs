// Cấp quyền Google Drive MỘT LẦN để lấy refresh token cho việc sao lưu tự động.
// Chạy TRÊN MÁY CỦA NGƯỜI có tài khoản Google sẽ chứa bản sao lưu (vd. tài khoản của trường), đăng nhập đúng tài khoản đó khi trình duyệt mở ra.
//
//   GOOGLE_DRIVE_CLIENT_ID=... GOOGLE_DRIVE_CLIENT_SECRET=... node scripts/google-drive-auth.mjs
//
// Cần OAuth client loại "Desktop app" trong Google Cloud Console (xem docs/huong-dan-sao-luu-google-drive.md).
// Quyền xin: chỉ "drive.file" — ứng dụng chỉ thấy tệp/thư mục do chính nó tạo, không đọc được phần còn lại của Drive.
// Refresh token được IN RA MÀN HÌNH (không ghi vào tệp nào): hãy dán thẳng vào biến GOOGLE_DRIVE_REFRESH_TOKEN trên Vercel.
import http from "node:http";
import { randomBytes } from "node:crypto";

const id = process.env.GOOGLE_DRIVE_CLIENT_ID;
const secret = process.env.GOOGLE_DRIVE_CLIENT_SECRET;
if (!id || !secret) {
  console.error("Thiếu GOOGLE_DRIVE_CLIENT_ID hoặc GOOGLE_DRIVE_CLIENT_SECRET.");
  process.exit(2);
}
const PORT = 53682;
const redirect = `http://127.0.0.1:${PORT}/callback`;
const state = randomBytes(16).toString("hex");
const url =
  "https://accounts.google.com/o/oauth2/v2/auth?" +
  new URLSearchParams({
    client_id: id,
    redirect_uri: redirect,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/drive.file",
    access_type: "offline",
    prompt: "consent", // bắt buộc để Google luôn trả refresh token
    state,
  });

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, redirect);
  if (u.pathname !== "/callback") return res.writeHead(404).end();
  const done = (code, msg) => {
    res.writeHead(code, { "Content-Type": "text/html; charset=utf-8" }).end(`<meta charset="utf-8"><body style="font-family:sans-serif;padding:40px"><h2>${msg}</h2><p>Bạn có thể đóng cửa sổ này và quay lại cửa sổ lệnh.</p></body>`);
    setTimeout(() => server.close(() => process.exit(code === 200 ? 0 : 1)), 300);
  };
  if (u.searchParams.get("state") !== state) return done(400, "Phiên không hợp lệ (state sai). Hãy chạy lại lệnh.");
  if (u.searchParams.get("error")) return done(400, `Google báo lỗi: ${u.searchParams.get("error")}`);
  const code = u.searchParams.get("code");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: code ?? "", client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: "authorization_code" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.refresh_token) {
    console.error("\nKhông lấy được refresh token:", j.error_description ?? j.error ?? r.status);
    console.error("Nếu Google nói đã cấp trước đó: vào https://myaccount.google.com/permissions, gỡ quyền của ứng dụng rồi chạy lại.");
    return done(500, "Không lấy được refresh token. Xem cửa sổ lệnh.");
  }
  console.log("\n================ THÀNH CÔNG ================");
  console.log("Dán giá trị sau vào Vercel → Settings → Environment Variables (đánh dấu Sensitive):\n");
  console.log(`GOOGLE_DRIVE_REFRESH_TOKEN=${j.refresh_token}\n`);
  console.log("Cùng với GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET và CRON_SECRET. KHÔNG gửi giá trị này cho ai.");
  done(200, "Đã cấp quyền thành công");
});
server.listen(PORT, "127.0.0.1", () => {
  console.log("Mở đường dẫn sau trong trình duyệt, đăng nhập ĐÚNG tài khoản Google sẽ chứa bản sao lưu, rồi bấm Cho phép:\n");
  console.log(url + "\n");
  console.log(`(đang chờ kết quả tại ${redirect} — bấm Ctrl+C để huỷ)`);
});
