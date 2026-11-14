# Hướng dẫn bật sao lưu tự động lên Google Drive

Hệ thống tự sao lưu **hàng tuần** toàn bộ dữ liệu (tài khoản, hồ sơ, thông báo, nhật ký, cài đặt trường) và **hàng ngày** sao chép thêm các file PDF bài báo mới vào một tài khoản Google Drive.
Làm theo thứ tự. **Không gửi khoá/refresh token cho ai (kể cả Claude)**; chỉ dán vào Vercel.

> **Lưu ý riêng tư:** bản sao lưu chứa đầy đủ CCCD, điện thoại, địa chỉ của giảng viên. Hãy dùng tài khoản Google **do nhà trường quản lý**, bật Xác minh 2 bước, chỉ chia sẻ thư mục `LLKH-backup` cho đúng người cần.
> Mặc định bản sao lưu **không mã hoá** (xem mục "Mã hoá tuỳ chọn" nếu muốn bật).

## Kết quả trên Drive
```
LLKH-backup/
  du-lieu/    llkh-du-lieu-2026-11-15T20-00-03Z.json   ← mỗi tuần một tệp, giữ 12 bản gần nhất
  file-pdf/   <mã người dùng>__<tên>.pdf                ← mỗi PDF một lần, không trùng lặp
```
Thư mục do chính ứng dụng tạo; ứng dụng chỉ có quyền `drive.file` nên **không đọc được bất kỳ tệp nào khác trong Drive**.

## Bước 1. Chuẩn bị Google Cloud (người có tài khoản Google của trường làm)
1. Vào https://console.cloud.google.com, chọn dự án (có thể dùng chung dự án đăng nhập Google hiện có, hoặc tạo dự án mới).
2. **APIs & Services → Library** → tìm **Google Drive API** → **Enable**.
3. **APIs & Services → OAuth consent screen** (hoặc "Google Auth platform"):
   - Tài khoản Google Workspace của trường và dự án thuộc tổ chức đó → chọn **Internal** (khoá không bao giờ hết hạn).
   - Nếu chỉ chọn được **External** → sau khi điền thông tin cơ bản, bấm **Publish app** (đưa lên "In production"). **Nếu để ở "Testing", khoá sẽ tự hết hạn sau 7 ngày và sao lưu sẽ dừng.**
   - Quyền dùng là `drive.file` (loại không nhạy cảm), thường không cần Google xác minh.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID** → Application type: **Desktop app** → Create. Ghi lại **Client ID** và **Client secret**.

## Bước 2. Cấp quyền một lần (trên máy tính, tài khoản Google của trường)
Mở PowerShell tại thư mục dự án và chạy (thay giá trị của bạn):
```powershell
$env:GOOGLE_DRIVE_CLIENT_ID="...";  $env:GOOGLE_DRIVE_CLIENT_SECRET="..."
node scripts/google-drive-auth.mjs
```
Mở đường dẫn hiện ra, **đăng nhập đúng tài khoản Google sẽ chứa bản sao lưu**, bấm **Cho phép**. Quay lại cửa sổ lệnh sẽ thấy dòng `GOOGLE_DRIVE_REFRESH_TOKEN=...`. Sao chép dòng đó (đừng lưu vào tệp, đừng gửi ai).
Nếu Google báo không có refresh token: vào https://myaccount.google.com/permissions, gỡ quyền của ứng dụng rồi chạy lại.

## Bước 3. Đặt biến trên Vercel (Settings → Environment Variables, môi trường Production; bật **Sensitive**)
| Biến | Giá trị |
|---|---|
| `GOOGLE_DRIVE_CLIENT_ID` | Client ID ở bước 1 |
| `GOOGLE_DRIVE_CLIENT_SECRET` | Client secret ở bước 1 |
| `GOOGLE_DRIVE_REFRESH_TOKEN` | Giá trị in ra ở bước 2 |
| `CRON_SECRET` | Một chuỗi ngẫu nhiên dài. Tạo bằng: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

Tuỳ chọn: `BACKUP_KEEP` (số bản dữ liệu giữ lại, mặc định 12), `BACKUP_PDF_PER_RUN` (số PDF tải lên mỗi lần chạy, mặc định 25), `BACKUP_PASSPHRASE` (xem bên dưới).
Sau đó **Redeploy** để biến có hiệu lực.

## Bước 4. Chạy thử ngay (không cần chờ lịch)
Vercel → dự án → **Settings → Cron Jobs** → bấm **Run** ở dòng `part=db`. Hoặc PowerShell (thay khoá của bạn):
```powershell
Invoke-RestMethod -Headers @{Authorization="Bearer <CRON_SECRET>"} "https://hcmute-llkh.vercel.app/api/cron/backup?part=db"
```
Thành công khi thấy `ok : True` và trên Drive xuất hiện thư mục `LLKH-backup/du-lieu` có một tệp `.json`.
Admin trường mở **Admin Dashboard → Nhật ký bảo mật** sẽ thấy dòng `backup:db` (số tài khoản, số hồ sơ, dung lượng). **Mỗi tuần hãy liếc qua nhật ký:** dòng `backup:fail` nghĩa là lần sao lưu đó thất bại (kèm lý do).

## Lịch chạy (`vercel.json`)
- Dữ liệu: Chủ nhật 20:00 UTC (3:00 sáng thứ Hai giờ Việt Nam).
- PDF mới: mỗi ngày 21:00 UTC (4:00 sáng). Tải tăng dần, mỗi lần tối đa `BACKUP_PDF_PER_RUN` file nên PDF lớn sẽ được tải xong trong vài ngày.
- Gói Vercel Hobby có thể chạy lệch tới khoảng 1 giờ so với giờ hẹn.

## Khôi phục dữ liệu
1. Tải tệp `llkh-du-lieu-….json` từ Drive về máy.
2. Xem trước (không ghi gì): `node --env-file=.env.local scripts/restore-backup.mjs <đường dẫn tệp>`
3. Ghi thật vào Supabase của `SUPABASE_URL` trong `.env.local`: thêm `--apply`.
   - Ghi theo `id`: dòng đã có bị **ghi đè** bằng bản sao lưu, dòng chỉ có ở đích **giữ nguyên**, không xoá gì; chạy lại nhiều lần an toàn.
   - Từ chối khôi phục nếu bản sao lưu không có tài khoản nào.
   - Nên khôi phục vào một dự án Supabase **trống** (dự án mới) trước khi chuyển web sang dùng.
4. File PDF trên Drive là tệp thường, tải về được. Công cụ nạp lại PDF vào kho R2 **chưa có** (làm khi cần).

## Mã hoá tuỳ chọn
Đặt `BACKUP_PASSPHRASE` trên Vercel thì **tệp dữ liệu** được mã hoá AES-256 trước khi rời máy chủ (đuôi `.json.enc`); Google và người xem Drive chỉ thấy dữ liệu vô nghĩa. Khôi phục: thêm `--passphrase=<mật khẩu>`.
**Mất mật khẩu = không giải mã được**, hãy cất ở nơi an toàn khác. Mã hoá chỉ áp dụng cho tệp dữ liệu, **không** áp dụng cho PDF.

## Khi nào sao lưu có thể dừng
- Refresh token bị thu hồi/hết hạn (đổi mật khẩu Google kèm thu hồi, consent screen để "Testing"…): nhật ký có `backup:fail` ghi "hết hạn hoặc bị thu hồi" → chạy lại Bước 2, cập nhật `GOOGLE_DRIVE_REFRESH_TOKEN`.
- Supabase bị tạm dừng (gói miễn phí): sao lưu lỗi cho tới khi bấm Restore. Đặt lịch gọi `/api/health` để tránh.
- Drive đầy (15 GB miễn phí): PDF dừng tải; xoá bớt hoặc dùng tài khoản có dung lượng lớn hơn.
- Dữ liệu rất lớn (hàng chục nghìn hồ sơ) có thể vượt giới hạn 60 giây của hàm; khi đó cần chuyển sang chạy bằng GitHub Actions.
