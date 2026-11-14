# Hướng dẫn thiết lập Cloudflare R2 cho file PDF bài báo

Làm theo thứ tự. **Không gửi khoá bí mật cho ai (kể cả Claude)**; chỉ dán vào Vercel và `.env.local`.
Giao diện Cloudflare có thể đổi tên mục; nếu không thấy đúng tên, tìm mục "R2 Object Storage".

## Bước 1. Tạo tài khoản và bật R2
1. Vào https://dash.cloudflare.com/sign-up, tạo tài khoản, xác nhận email.
2. Menu bên trái chọn **Storage & databases → R2 object storage** (hoặc "R2").
3. Bấm bật/đăng ký R2. **Cloudflare có thể yêu cầu thêm phương thức thanh toán** dù vẫn trong hạn mức miễn phí
   (10 GB lưu trữ, 1 triệu thao tác ghi, 10 triệu thao tác đọc mỗi tháng; băng thông tải về miễn phí). Nếu bạn không muốn gắn thẻ, dừng lại và báo Claude.

## Bước 2. Tạo bucket
1. **Create bucket**, tên: `llkh-papers` (chữ thường, không dấu).
2. Location: **Automatic** (hoặc gợi ý khu vực châu Á - Thái Bình Dương). Storage class: **Standard**.
3. **Giữ bucket ở chế độ riêng tư**: KHÔNG bật "Public access" / "r2.dev subdomain" / "Custom domain".

## Bước 3. Cấu hình CORS cho bucket (để trình duyệt tải file lên trực tiếp)
Vào bucket → **Settings → CORS Policy → Add CORS policy**, dán:

```json
[
  {
    "AllowedOrigins": ["https://hcmute-llkh.vercel.app", "http://localhost:3000"],
    "AllowedMethods": ["GET", "PUT", "DELETE", "HEAD"],
    "AllowedHeaders": ["content-type", "content-length"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```
Sau này có tên miền riêng thì thêm vào `AllowedOrigins`.

## Bước 4. Tạo khoá truy cập (API token)
1. Trang **R2 overview → Manage API tokens → Create API token**.
2. Permissions: **Object Read & Write**. Specify bucket: chỉ **llkh-papers**. TTL: không giới hạn.
3. Bấm Create. Cloudflare hiện **Access Key ID** và **Secret Access Key** — **chỉ hiện một lần**, hãy copy ngay vào nơi an toàn.
4. Lấy thêm **Account ID** (hiện ở trang R2 overview, cột bên phải).

## Bước 5. Chuyển các file PDF hiện có (làm TRƯỚC khi bật R2 trên web)
Thêm 4 dòng này vào file `.env.local` trên máy bạn (giá trị của bạn):
```
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=llkh-papers
```
Chạy thử (không ghi gì), rồi chạy thật:
```
node --env-file=.env.local scripts/migrate-storage-to-r2.mjs --dry-run
node --env-file=.env.local scripts/migrate-storage-to-r2.mjs
```
Công cụ chép từng file, kiểm tra kích thước, **không xoá gì ở Supabase**, chạy lại nhiều lần được.

## Bước 6. Bật R2 trên web
Vercel → dự án hcmute-llkh → **Settings → Environment Variables**, thêm cho môi trường **Production** (bốn biến như trên;
đánh dấu **Sensitive** cho `R2_SECRET_ACCESS_KEY`). Sau đó **Redeploy** để biến có hiệu lực.
Từ lúc này file mới lưu lên R2 và file cũ cũng đọc từ R2.

## Bước 7. Kiểm tra
- Tải một PDF thử vào một công bố, bấm xem lại. Mở file được là đúng.
- Xem một PDF cũ (đã chuyển ở bước 5).
- Nếu file không tải lên được, mở Console của trình duyệt (F12): lỗi CORS nghĩa là Bước 3 chưa đúng (sai địa chỉ trong `AllowedOrigins`).

## Bước 8. Dọn Supabase (sau khi chắc chắn mọi thứ ổn, vài ngày sau)
Supabase → Storage → bucket `papers`: xoá các file cũ để giải phóng dung lượng.

## Hoàn tác
Gỡ 4 biến `R2_*` khỏi Vercel và Redeploy: web tự quay về dùng Supabase Storage (file cũ vẫn còn ở đó nếu bạn chưa xoá ở Bước 8).

## Bước 9. Dữ liệu SJR (xếp hạng Q) cũng nằm ở R2
Khi đã đặt biến `R2_*`, dữ liệu SJR mới nạp sẽ lưu ở R2 (thư mục `sjr/` trong bucket), không tốn dung lượng Supabase.
Dữ liệu SJR đã có ở Supabase cần chuyển một lần, TRƯỚC khi đưa phiên bản này lên Vercel:
```
node --env-file=.env.local scripts/migrate-sjr-to-r2.mjs --dry-run
node --env-file=.env.local scripts/migrate-sjr-to-r2.mjs
```
Công cụ chỉ đọc Supabase, không xoá gì. Sau vài ngày tra Q ổn định có thể xoá dữ liệu cũ trong bảng `sjr_journals`.
