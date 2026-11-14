# CLAUDE.md

Hướng dẫn cho Claude Code khi làm việc trong dự án này.

## 1. Tổng quan

**Website Lý lịch Khoa học HCMUTE** — nền tảng quản lý Lý lịch khoa học (LLKH) cho giảng viên
Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh (1 Võ Văn Ngân, P. Thủ Đức, TP.HCM · hcmute.edu.vn).
Đặc tả nghiệp vụ gốc: `[PRD] Website Lý lịch Khoa học HCMUTE.docx` (ở thư mục gốc). Khi PRD và code mâu thuẫn, hỏi lại người dùng.

Tài liệu tham chiếu giao diện/chức năng: `lylichkhoahoc...scientist_home.png` (bố cục hồ sơ),
`godly.design_website_paradigmai_.png` (phong cách tối giản), logo trường `public/brand/hcmute-logo.png`.

- Ngôn ngữ giao diện: **tiếng Việt**. Code, tên biến, commit: tiếng Anh.
- Hai vai trò: **User** (giảng viên) và **Admin** (email nằm trong `ADMIN_EMAILS`).

## 2. Quy tắc bắt buộc

1. **Sau mỗi thay đổi lớn** phải chụp screenshot trang chạy thật (`pnpm shot`, hoặc `node scripts/e2e.mjs` — lưu ở
   `docs/screenshots/`) và **so sánh với design gốc / PRD**, nêu rõ điểm khác biệt trong báo cáo.
2. **Giao diện nền sáng** cho môi trường giáo dục: không dark mode, không khối nền đen.
3. **Chỉ tối ưu cho máy tính** (≥ 1280px, layout tối thiểu 1100px). Không làm mobile.
4. **Mọi section phải có animation khi scroll**: dùng `Section` / `Reveal` / `PageHeader` trong
   `src/components/ui/primitives.tsx` (fade + trượt lên, chạy một lần, tôn trọng `prefers-reduced-motion`).
5. **Hạn chế nhập text tự do**: thứ gì liệt kê được thì dùng `select`/list (quốc gia, tỉnh, dân tộc — sắp theo dân số,
   học vị, cấp đề tài…) để dễ thống kê. Ngày/tháng/năm dùng ô ngày hoặc select năm.
6. **Phải bấm “Chỉnh sửa” mới được thêm/sửa** hồ sơ (PRD 3.2). Chế độ xem mặc định là chỉ đọc.

## 3. Chức năng đã triển khai (theo PRD)

| Mục PRD | Triển khai | File chính |
|---|---|---|
| 3.1 Đăng nhập Google | OAuth Google thủ công + cookie JWT; **tài khoản mới vào dùng ngay (không cần duyệt)**, admin vẫn khoá/mở khoá được | `lib/session.ts`, `app/api/auth/*`, `app/login`, `app/pending` |
| 3.2 Form hồ sơ theo tab | Cơ bản · Đào tạo (học vị/học hàm/ngoại ngữ) · Công tác · Đề tài · Công bố · Giải thưởng · Bổ sung | `components/profile/profile-editor.tsx` |
| Chuẩn hoá luận án/luận văn/khóa luận theo học vị | `THESIS_LABEL` | `lib/rules.ts` |
| Gợi ý địa chỉ + định vị Google Maps | OpenStreetMap Nominatim + link Google Maps | `components/profile/address-field.tsx` |
| Up file bài báo → hệ thống điền | Tab “Tải file bài báo” trong modal công bố → AI | `profile-editor.tsx`, `api/ai/parse` |
| 3.3 AI CV Parser (kéo thả, xem & sửa trước khi lưu, nút sang up công bố) | `/nhap-cv` | `components/profile/cv-import.tsx`, `api/ai/parse`, `lib/parsed.ts` |
| 3.4 Xuất .docx theo mẫu BM04/QT03/ĐT, chọn thêm giáo trình/giải thưởng (mục V) | `/xuat-cv` | `lib/export-docx.ts`, `api/export` |
| 3.5 Admin: duyệt/từ chối/khoá, lọc (trạng thái, khoa, vai trò, nhu cầu), tìm kiếm thông minh | `/admin` | `components/admin/admin-console.tsx`, `api/admin/*` |
| 3.6 Chatbot hỗ trợ | `/ho-tro` | `api/chat` |
| 3.6 Kiểm tra bài báo có thật | Đối chiếu Crossref theo DOI/tên bài | `api/verify` |
| 3.6 Học vị/chức danh cao nhất + thời điểm | `highestQualification` | `lib/rules.ts` |
| 3.6 Ràng buộc (PGS/GS cần Tiến sĩ; hội đồng ≥ Tiến sĩ; hướng dẫn ≥ Thạc sĩ) | Kiểm tra cả client lẫn server (422) | `lib/rules.ts` (`MIN_DEGREE`, `TITLE_REQUIRES`) |
| 3.6 Matching + xuất danh sách không có liên lạc | CSV chỉ thông tin căn bản | `api/admin/users?format=csv` |
| 3.6 Ghép hướng nghiên cứu + thông báo riêng | AI (nếu có key) hoặc từ khoá | `api/admin/match`, `/thong-bao` |
| 3.6 Thống kê công bố theo tháng/quý/năm, đạt/không đạt | `/admin` → Báo cáo NCKH | `api/admin/report` |

## 4. Tech stack & kiến trúc

- **Next.js 16 (App Router) + TypeScript strict + Tailwind 4**; icon `lucide-react`.
- **Lưu trữ** (`lib/db.ts`): có `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` → **Supabase** (PostgREST qua fetch, schema ở
  `supabase/schema.sql`, mỗi bảng `id` + `data jsonb`, RLS bật và không có policy — chỉ server truy cập bằng service role).
  Không có → file JSON `data/db.json` (gitignore) để chạy cục bộ. Trên Vercel thiếu cấu hình Supabase sẽ báo lỗi rõ ràng.
  `mutateDb()` chỉ ghi những bản ghi thay đổi. Kiểm thử adapter bằng `scripts/mock-supabase.mjs` (giả lập PostgREST).
- **Auth**: Google OAuth viết tay (`api/auth/google` → `callback`), phiên = JWT HS256 trong cookie httpOnly (`jose`).
  Không dùng middleware; chặn truy cập bằng `requireApproved()` / `requireAdminPage()` / `apiUser()`.
- **AI**: gọi thẳng Anthropic Messages API (`lib/ai.ts`), model mặc định `claude-sonnet-5-5` (đổi bằng `ANTHROPIC_MODEL`).
  Không có key → bóc tách cơ bản (DOCX), chatbot FAQ, ghép cặp bằng từ khoá. PDF **cần** key.
- **Xuất Word**: thư viện `docx`; đọc Word: `mammoth`.
- **Không bật `cacheComponents`** (app render theo từng request vì có đăng nhập).

```
src/
  app/
    login/ pending/            # công khai
    (app)/                     # cần đăng nhập + được duyệt: /, ho-so, nhap-cv, xuat-cv, thong-bao, ho-tro, admin
    api/                       # auth, profile, ai/parse, verify, export, chat, notifications, admin/*
  components/ui|layout|profile|admin
  lib/  types · constants (danh mục) · rules (nghiệp vụ) · db · seed · session · ai · admin · export-docx · parsed
scripts/  shot.mjs (chụp ảnh) · e2e.mjs, e2e2.mjs, e2e3.mjs, e2e4.mjs (kiểm thử) · mock-supabase.mjs · build-fonts.mjs
```

Thêm danh mục/lựa chọn mới ở `lib/constants.ts`; thêm/đổi quy tắc nghiệp vụ ở `lib/rules.ts` (một nơi duy nhất).

## 5. Cấu hình (`.env.local`, xem `.env.example`)

| Biến | Ý nghĩa |
|---|---|
| `AUTH_SECRET` | Khoá ký phiên (bắt buộc đổi khi deploy) |
| `ADMIN_EMAILS` | Email admin, phân cách bằng dấu phẩy |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Đăng nhập Google. Redirect URI: `<domain>/api/auth/callback` |
| `GEMINI_API_KEY` | Bật AI **miễn phí** bằng Google Gemini (khoá tại aistudio.google.com/apikey); ưu tiên số 1. `GEMINI_MODEL` mặc định `gemini-flash-lite-latest` (dự phòng `gemini-flash-latest`) |
| `ANTHROPIC_API_KEY` | Bật AI bằng Claude (trả phí), dùng khi không có `GEMINI_API_KEY` |
| `ALLOW_DEMO_LOGIN=1` | Cho phép “đăng nhập thử” không cần Google — **TẮT khi deploy thật** |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Bật lưu trữ Supabase (khoá service role KHÔNG bao giờ để lộ ra trình duyệt) |
| `SEED_DEMO=1` | Tạo 5 giảng viên mẫu khi DB còn trống (bỏ khi chạy thật) |
| `INSECURE_COOKIE=1` | Chỉ để chạy `pnpm start` trên http://localhost |

## 6. Design system — tối giản, hiện đại, chuyên nghiệp

Bảng màu lấy từ logo HCMUTE (tokens trong `src/app/globals.css`; dùng class `bg-accent`, `text-muted`, `border-line`…,
**không hard-code hex** trong component):
- Xanh logo `--accent #0b5aa8` (nút chính, liên kết), xanh navy `--accent-strong #08407a` (hover, tiêu đề thanh bên).
- **Thanh bên trái xanh dương nhạt**: gradient `--sidebar #e4eefa → --sidebar-deep #d4e4f5`, viền `--sidebar-line`;
  mục đang chọn nền trắng + vạch xanh bên trái; vạch gradient xanh→đỏ→cam 3px ở đỉnh.
- Đỏ logo `--brand-red` chỉ cho huy hiệu thông báo; cam `--brand-orange` chỉ cho điểm nhấn rất nhỏ.
- Chữ/viền ngả xanh navy (`--fg #0c1b33`, `--border #dde6f1`), nền chính trắng, header bảng `--bg-subtle #f3f7fc`.
- **Logo chìm**: ảnh logo cố định góc dưới phải, `opacity 0.06`, `pointer-events-none` (trong `app-shell.tsx`, `pending/page.tsx`).

- Font: **chỉ một kiểu chữ — *Inter*** (subset `vietnamese`) cho toàn web: tiêu đề, nội dung, nhãn đầu bảng, nhãn thanh bên. Không dùng chữ đơn cách (mono) hay chữ hoa giãn cách; `font-display` chỉ là tên lớp cho tiêu đề và cùng phông Inter. Nhãn đầu bảng/đầu mục: `text-[13px] font-semibold text-muted` (chữ thường như câu văn). Lý lịch xuất ra (PDF/Word/xem trước) vẫn dùng Times/Tinos theo mẫu, không thuộc quy tắc này.
- Viền mảnh thay vì đổ bóng; một màu nhấn duy nhất.
- Form dạng modal (thêm/sửa) dựng từ `RecordModal` + `FieldDef`; bảng dùng `RecordTable`.
- Tránh lỗi UI nêu trong PRD: giới tính + ngày sinh cùng hàng với họ tên; không để ô trống quá dài.
- Accessibility: label gắn input, `role="switch"`/`tab`/`dialog`, focus ring rõ, Esc đóng modal.

## 7. Quy ước code

- Server Component mặc định; `"use client"` chỉ khi cần tương tác.
- Quy tắc nghiệp vụ kiểm tra **ở server** (route handler) — client chỉ để phản hồi sớm.
- Route admin kiểm tra `apiUser({ admin: true })`; giảng viên chỉ đọc/ghi hồ sơ của mình.
- Dữ liệu nhạy cảm (CCCD, SĐT, địa chỉ): không log; danh sách ghép cặp xuất ra **không** gồm thông tin liên lạc.
- Khi sửa file tiếng Việt bằng PowerShell, **luôn đọc/ghi UTF-8 tường minh** (đã từng làm hỏng dấu); ưu tiên công cụ Edit.
- Commit theo Conventional Commits; không thêm dependency khi chưa cần.
- **Quy trình gộp**: làm trên nhánh riêng → kiểm thử (tsc, lint, build, e2e liên quan) → nếu đạt hết thì **tự gộp vào `main` và đẩy lên** (Vercel tự deploy), rồi báo kết quả; không cần chờ chủ dự án nói "gộp nhánh". **Vẫn hỏi trước** khi: đổi cấu trúc dữ liệu/schema, xoá dữ liệu cũ, đổi phân quyền, ghi vào Supabase/R2 thật, đổi biến môi trường Vercel, nâng cấp phụ thuộc lớn. Lỗi sau deploy: Instant Rollback trên Vercel (dữ liệu không mất).

## 8. Lệnh thường dùng (PowerShell trong `D:\concac`)

```powershell
pnpm dev                    # chạy dev  → http://localhost:3000
pnpm build ; pnpm start     # bản production (cần INSECURE_COOKIE=1 nếu chạy http)
pnpm lint
pnpm shot                   # chụp viewport.png/full.png (cần app đang chạy)
node scripts/e2e.mjs        # kiểm thử luồng chính + sinh ảnh docs/screenshots/01..10
Remove-Item data -Recurse   # xoá dữ liệu cục bộ để làm lại từ đầu
```

Next.js 16 khác bản cũ: đọc `node_modules/next/dist/docs/` trước khi dùng API lạ (xem `AGENTS.md`).

## 8.1 Đợt chỉnh sửa 1 (file `Chinh sua 1 (1).pdf`) — đã làm

| Yêu cầu | Triển khai |
|---|---|
| Cột file PDF cho công bố, xem trực tiếp | `Publication.fileId/fileName`; kho `lib/storage.ts` + `api/files` (Supabase Storage bucket riêng tư `papers`, signed URL; cục bộ: `data/uploads`) |
| Tên bài link tới DOI | `titleCell` trong `profile-editor.tsx` (`doi.org/<doi>` hoặc `url`) |
| Tìm bài → danh sách để chọn | `api/papers/search` (Crossref, 8 kết quả) + danh sách “Chọn” trong `PublicationModal` |
| Bóc tách file bài báo tự điền | tab “Tải file bài báo”: vừa lưu PDF vừa đọc nội dung (AI nếu có khoá, không thì cơ bản) |
| Kính lúp tìm nhanh trong danh sách tỉnh/quê/dân tộc… | `SearchSelect` (`components/ui/inputs.tsx`) |
| Ngày dd/mm/yyyy, không ở tương lai | `DateInput` + `validateProfile` (server) |
| Chức vụ / lĩnh vực có mục “Khác” | `SearchSelect allowOther`, `FieldAdder` |
| SĐT 10 số, CCCD 12 số, báo đỏ ngay | `DigitsInput` + `phoneError`/`citizenIdError` (client + server 422) |
| Đề tài “Không đạt” không cần năm nghiệm thu | `projectError`, `NO_END_YEAR_RANKS` |
| Xuất Word/PDF + xem trước | `cv-preview.tsx` (HTML A4) + `window.print()` (PDF) + `api/export` (Word) |
| Admin: biểu đồ năm/quý/tháng, theo khoa/bộ môn + danh sách công bố | `/` (admin) → `admin-overview.tsx`, `api/admin/overview`, `api/admin/publications` |
| Bảo mật tài khoản admin | phiên admin 8 giờ; thao tác nhạy cảm cần đăng nhập ≤ 1 giờ (`adminSensitive`, 401 `reauth`); nhật ký `audit_logs`; `ADMIN_ALLOWED_DOMAIN`; chặn đăng nhập thử cho admin ở production; header bảo mật |

Kiểm thử: `node scripts/e2e.mjs` (30 bước) và `node scripts/e2e2.mjs` (36 bước) với `scripts/mock-supabase.mjs`
(giả lập cả PostgREST lẫn Storage) và `ALLOW_DEMO_ADMIN=1`.

## 8.2 Hồ sơ trực tuyến (ORCID / Scholar / LinkedIn…)

- Tab “Hồ sơ trực tuyến” trong Hồ sơ khoa học; dữ liệu `Profile.online` (`OnlineProfile` trong `lib/types.ts`).
- **Chỉ hiện trên web và trang admin, không xuất ra lý lịch** (`cv-preview.tsx`, `export-docx.ts` không đọc `online`).
- Kiểm tra ở `lib/rules.ts` (`orcidError`, `urlError`, `safeUrl`, `ONLINE_LINKS`): ORCID dạng `0000-0000-0000-000X`;
  chỉ nhận `http(s)://` (chặn `javascript:`/`data:`); LinkedIn/GitHub/ResearchGate/Facebook/Scholar phải đúng miền;
  tối đa 5 liên kết khác; giới thiệu ≤ 500 ký tự. Hiển thị bằng `online-links.tsx` (`rel="noopener noreferrer nofollow"`).
- Hồ sơ cũ thiếu `online` được bổ sung mặc định khi đọc DB (`withDefaults`). `lucide-react` v1 không còn icon thương hiệu
  (Linkedin, Github, Facebook) → dùng icon chung.
- Kiểm thử: `node scripts/e2e3.mjs` (15 bước).

## 8.3 Đợt chỉnh sửa 2 (file `Chinh sua 2.pdf`) — đã làm

| Yêu cầu | Triển khai |
|---|---|
| Tìm công bố theo tác giả / email tác giả / đơn vị | `api/papers/search` (Crossref `query.author`, `query.affiliation`; email → ORCID công khai → `filter=orcid`); nút “Bài của tôi” theo ORCID/tên; admin tìm theo tên/email/đơn vị/tác giả (`api/admin/publications`) |
| Xuất CV: mục 1 và 2 song song, xem trước lớn hơn | `export-panel.tsx` lưới 2 cột (cột trái cố định), `FitPreview` thu phóng A4 |
| Xếp hạng Q1–Q4 theo SCImago SJR | `Publication.quartile*`; `lib/sjr.ts` + `lib/sjr-parse.ts`; admin nạp CSV SJR (tab “Dữ liệu SJR”), tra theo ISSN/tên, chọn chuyên ngành; nhập tay + link SCImago khi không có dữ liệu |
| Thống kê theo Q trong Admin | `api/admin/overview` (`byQuartile`), `api/admin/publications?quartile=`, báo cáo/CSV có Q1–Q4 |
| Cấp/chuyển quyền admin có xác nhận | `PATCH api/admin/users` (`role`/`transfer` + `confirmEmail`, phiên ≤ 1 giờ, nhật ký, thông báo); `RoleModal` |
| Bỏ duyệt lần đầu, giữ khoá tài khoản | `upsertUser` đặt `approved`; tài khoản `pending` cũ tự chuyển khi đăng nhập |
| Admin xem trước CV (mắt), tải về PDF thay vì Word | `CvPreviewModal`; `api/export?format=pdf` (`lib/export-pdf.ts`, pdf-lib + font Tinos nhúng — `scripts/build-fonts.mjs`) |

Lưu ý quan trọng:
- **SCImago chặn tải tự động (Cloudflare)** → không gắn cứng dữ liệu SJR. Admin tải CSV từ scimagojr.com (Journal Rankings → Download data) rồi nạp
  1 lần/năm; chỉ mục lưu ở bảng `sjr_journals` (Supabase) hoặc `data/sjr/<năm>.json`. Định dạng cột được nhận diện theo tên tiêu đề
  (chưa kiểm thử với tệp thật của SCImago — chỉ với tệp mẫu cùng định dạng).
- `Reveal` không giữ `transform` sau khi hiện xong: transform trên phần tử cha làm `position: fixed` (hộp thoại) bị lệch.
- `lib/pdf-fonts.ts` ~2MB do `build-fonts.mjs` sinh ra; không sửa tay.
- Admin thuộc `ADMIN_EMAILS` luôn là admin (không gỡ được từ giao diện).
- Kiểm thử: `node scripts/e2e4.mjs` (54 bước, chạy trên dữ liệu sạch của mock Supabase).

## 9. Việc còn lại / rủi ro đã biết

- **Chạy lại `supabase/schema.sql`** (bảng mới `sjr_journals`) trước khi nạp dữ liệu SJR trên Supabase thật.

- Supabase Storage mới thử với máy chủ giả lập; cần kiểm tra trên dự án thật (bucket `papers` được tạo tự động khi tải file đầu tiên).
- Bảng `audit_logs`: chạy lại `supabase/schema.sql` (thiếu bảng thì ứng dụng vẫn chạy, chỉ không lưu nhật ký).
- Xuất PDF dùng hộp thoại in của trình duyệt (“Lưu dưới dạng PDF”), chưa sinh PDF phía server.
- 2FA cho admin do Google tài khoản đảm nhiệm: yêu cầu admin bật Xác minh 2 bước trên tài khoản Google.

- Adapter Supabase đã kiểm thử với máy chủ giả lập, **chưa với dự án Supabase thật**. Mỗi request đang đọc toàn bộ 3 bảng;
  khi dữ liệu lớn (hàng nghìn hồ sơ) cần chuyển sang truy vấn theo điều kiện/phân trang.
- Đăng nhập Google và AI **chưa kiểm thử với khoá thật** (chỉ kiểm thử luồng demo + code path). Cần tạo OAuth client và API key.
- Mẫu Word hiện được dựng bằng code theo mẫu BM04/QT03/ĐT; nếu nhà trường có file `.docx` mẫu chính thức thì nên đổ dữ liệu vào đúng file đó.
- Ngưỡng học vị cho hội đồng/hướng dẫn là giả định (`MIN_DEGREE`) — cần nhà trường xác nhận.
- Danh sách Khoa (`FACULTIES`) và tỉnh/thành (63 tỉnh cũ) cần rà soát theo thực tế.
- Chưa có: phân trang cho bảng admin lớn, nhật ký thao tác, gửi email thông báo.

## 8.4 Xuất lý lịch theo mẫu Phụ lục III (file `Scientist_Profile_Bảo Hân Hoàng (1).pdf`)

- PDF (`lib/export-pdf.ts`, pdf-lib) dựng theo **toạ độ chính xác** của mẫu: khổ A4, lề, phông Tinos (Times New Roman) nhúng
  **không subset** (`subset:false` — subset của fontkit làm hỏng dấu tiếng Việt), số trang Courier 13pt. Giá trị đi liền sau
  nhãn trên cùng dòng (không chấm dẫn); tiêu đề/văn bản tĩnh giữ nguyên chữ của mẫu (kể cả “TÊN CƠ SỞ ĐÀO TẠO”).
- Mục V (giáo trình, sách, giải thưởng) chỉ có khi xuất mở rộng. Dòng dài tự xuống dòng và đẩy dòng sau xuống; tiêu đề III
  bám theo nội dung (không cố định toạ độ) nên không chồng chữ khi phần II tràn sang trang 2.
- Word (`lib/export-docx.ts`): tab stop = (x − 79.2)×20 twips, bảng độ rộng cố định; chỉ kiểm tra qua XML (không dựng ảnh được).
- Xem trước = chính file PDF trong iframe (`PdfPreview`), nên `X-Frame-Options: SAMEORIGIN`.
- Công cụ: `scripts/compare-template.mjs <mau.pdf> <xuat.pdf>` (so vị trí ±1pt), `scripts/render-pdf.mjs` (PNG bằng MuPDF),
  `scripts/make-template-sample.mjs` (hồ sơ trống), `scripts/make-rich-sample.mjs` (hồ sơ đầy đủ), `scripts/build-fonts.mjs`.

## 8.5 Nhiều trường dùng chung hệ thống

- Danh bạ trường ở `lib/schools.ts` (`SCHOOLS`): tên, tên ngắn, viết tắt, **tên miền email**, địa chỉ, website, **logo**, **danh sách khoa**.
  Trường mẫu `demo` (logo `public/brand/demo-logo.svg`) chỉ hiện khi không phải production hoặc đặt `SHOW_DEMO_SCHOOL=1` (dùng để kiểm thử).
- **Thêm trường mới**: chép logo vào `public/brand/<id>-logo.png`, thêm 1 mục vào `SCHOOLS`, đặt email admin đầu tiên của trường vào `ADMIN_EMAILS`.
- Xác định trường khi đăng nhập (`upsertUser`): email thuộc tên miền của trường → tự nhận; không khớp (Gmail cá nhân) → theo trường chọn ở
  trang đăng nhập (`SchoolPicker`, cookie `oauth_school`). Lưu ở `User.schoolId`; tài khoản cũ chưa có thì là `hcmute`/theo tên miền.
- Giao diện đổi theo trường: logo + tên + địa chỉ ở thanh bên, logo chìm, trang đăng nhập, trang tài khoản bị khoá (`app-shell.tsx`, `login`, `pending`).
- Dữ liệu theo trường: danh sách Khoa (hồ sơ, bộ lọc admin) lấy từ `school.faculties`; server từ chối khoa không thuộc trường (422);
  đơn vị công tác mặc định = tên trường (`emptyProfile`).
- **Cách ly dữ liệu**: admin chỉ thấy/sửa người của trường mình (`allRows(db, schoolId)`, `sameSchool`) — danh sách, hồ sơ, xuất CV, tệp PDF,
  thống kê, báo cáo, ghép cặp, gán Q, nhật ký, khoá/cấp quyền. “Phải còn ít nhất một admin” tính theo từng trường.
- `ADMIN_ALLOWED_DOMAIN` nay nhận nhiều miền, cách nhau bằng dấu phẩy. Dữ liệu SJR (Q1–Q4) dùng chung cho mọi trường.
- Kiểm thử: `node scripts/e2e5.mjs` (22 bước; cần `SHOW_DEMO_SCHOOL=1`, `ALLOW_DEMO_LOGIN=1`, mock Supabase sạch).
- Chưa có: giao diện quản lý trường (thêm trường/logo/khoa không cần sửa code), quản trị viên cấp hệ thống xem nhiều trường.

## 8.6 Đợt chỉnh sửa 3 (file `UPDATE LLKH.pdf`) — đã làm

| Yêu cầu | Triển khai |
|---|---|
| Bỏ dòng chữ nhỏ (eyebrow) và đoạn hướng dẫn dưới tiêu đề trang | `PageHeader` chỉ còn `title` + `action` |
| Thẻ con hiện ở sidebar như cây thư mục | `lib/nav-tabs.ts` (`OVERVIEW_TABS`, `PROFILE_TABS`, `ADMIN_TABS`); `app-shell.tsx` mở thẻ con dưới mục đang chọn; tab đồng bộ qua `?tab=` (`use-url-tab.ts`; `profile-editor.tsx` vẫn nhắc lưu khi còn thay đổi) |
| Thanh tab gọn, không thanh cuộn | `Tabs` bỏ `overflow-x-auto`, chữ 13px, `pb-2` |
| Cố định tiêu đề bảng khi cuộn | `thead` `sticky top-0`; khung bảng dùng `overflow-clip` (không `overflow-auto`, vì sẽ làm sticky mất tác dụng) |
| “Đã xác minh” chỉ tick, “Chưa xác minh” dấu chấm than cam | `VerifyIcon` (`primitives.tsx`), dùng ở `profile-editor.tsx` và `admin-overview.tsx` |

Lưu ý: không bọc bảng bằng `overflow-x-auto`/`overflow-hidden` nếu cần tiêu đề cố định.

## 8.7 Dọn dẹp & tối ưu code

- `readDb()` mặc định **không tải bảng `audit_logs`** (trên Supabase là cả một bảng, trước đây tải ở mọi request); chỉ `api/admin/audit` gọi `readDb({ audit: true })`.
  `logAudit` vẫn ghi bình thường trong `mutateDb`.
- `useToast()` (`primitives.tsx`) dùng chung cho thông báo nổi; `askReauth()` (`admin-console.tsx`) gom 4 chỗ hỏi đăng nhập lại; `uid()` (`lib/rules.ts`) là nơi duy nhất sinh id.
- Đã xoá 5 file svg mẫu của Next.js không dùng trong `public/`.

## 8.8 Bỏ thanh tab ngang, số lượng hiện ở sidebar

- Các trang Hồ sơ khoa học, Tổng quan (admin), Admin Dashboard **không còn thanh tab ngang**; chuyển thẻ chỉ qua thẻ con ở sidebar (`?tab=`).
  Tab lồng bên trong (Học hàm–Học vị/Ngoại ngữ, loại công bố, loại giải thưởng) vẫn dùng `Tabs`.
- Số bản ghi hiện cạnh thẻ con của Hồ sơ: `profileTabCounts()` (`lib/rules.ts`); giá trị đầu từ server (`(app)/layout.tsx`), sau đó `profile-editor.tsx`
  cập nhật tức thì qua `components/layout/nav-counts.ts` (store nhỏ + `useSyncExternalStore`).
- Kiểm thử e2e chuyển tab bằng `aside a:has-text(...)`. Chạy e2e cần **tắt AI** (`GEMINI_API_KEY=` `ANTHROPIC_API_KEY=`) và dữ liệu mock sạch cho từng bộ.

## 8.9 Nút “Tiếp” cuối mỗi thẻ của Hồ sơ khoa học

- `profile-editor.tsx` (`goNext`): nút “Tiếp →” màu chính (như “Chỉnh sửa”), `fixed` ở góc phải phía dưới màn hình khi cuộn (đặt ngoài `Reveal`; Toast nâng lên `bottom-20` để không đè); sang thẻ kế tiếp theo `PROFILE_TABS`, ở thẻ cuối (Hồ sơ trực tuyến) sang
  `AFTER_PROFILE_HREF` (`/nhap-cv`, `lib/nav-tabs.ts`). Còn thay đổi chưa lưu thì hỏi trước. Chuyển thẻ luôn cuộn lên đầu trang.
- `ownTabs`: danh sách `?tab=` do chính trình soạn thảo đẩy lên URL, để URL cập nhật trễ (bấm “Tiếp” liên tiếp rất nhanh) không kéo tab lùi lại.

## 8.10 Hai vùng cuộn độc lập

- `app-shell.tsx`: khung `h-screen overflow-hidden`; **thanh bên** (`aside`, `overflow-y-auto`) và **vùng nội dung** (`#app-scroll`, `overflow-y-auto`) mỗi bên một thanh cuộn.
  Trang không còn cuộn theo `window`: dùng `document.getElementById("app-scroll")` (đã tự đưa về đầu khi đổi trang; nút “Tiếp” cũng vậy).
- `thead` `sticky top-0` bám theo vùng `#app-scroll`. Script `e2e.mjs`/`shot.mjs` cuộn `#app-scroll`; ảnh `fullPage` giờ chỉ chụp đúng một khung màn hình.

## 8.11 Đợt chỉnh sửa 4 (file `Góp ý sửa T.Thiên.pdf`) — đã làm

| Yêu cầu | Triển khai |
|---|---|
| Thứ tự tab khi thêm công bố: Tìm DOI → Tải file → Nhập thủ công (thủ công để cuối, mặc định mở tab tìm) | `PublicationModal` (`profile-editor.tsx`); sửa bài cũ vẫn mở thẳng form |
| Tìm công bố chỉ theo **một** tiêu chí (Tên bài/DOI · Tên tác giả · Email · ORCID) | nhóm nút chọn `SEARCH_BY` + một ô nhập; `api/papers/search` vẫn nhận nhiều tham số nhưng giao diện chỉ gửi một |
| Bỏ khối đầu bị gạch chéo (BỘ GIÁO DỤC VÀ ĐÀO TẠO / Phụ lục III / LÝ LỊCH KHOA HỌC) ở PDF và Word | `export-pdf.ts`, `export-docx.ts` |
| “BỘ, NGÀNH” = Bộ quản lý trường (tự nhận theo trường), “TÊN CƠ SỞ ĐÀO TẠO” = cơ quan công tác trong hồ sơ | `School.ministry` (`lib/schools.ts`) → `opt.ministry` (`api/export`); tên cơ sở = `basic.workUnit` viết hoa, tự xuống dòng (tối đa 4 dòng) |

- **Thêm trường mới phải điền `ministry`** (vd. ĐH Công Thương → `"BỘ CÔNG THƯƠNG"`). Đầu trang PDF dịch lên theo số dòng của tên cơ sở; Word dùng bảng 2 cột không viền.
- e2e: mở modal công bố phải bấm tab “Nhập thủ công” trước khi điền tay.

## 8.12 Danh bạ trường → cơ quan chủ quản (Bộ/ngành)

- `lib/universities.ts`: ~270 cơ sở giáo dục đại học/học viện cả nước, gom theo cơ quan chủ quản (Bộ GD&ĐT, Y tế, VHTTDL, Công Thương, Xây dựng, Tài chính, NN&MT, Quốc phòng, Công an…, ĐHQG/đại học vùng, UBND tỉnh/thành). Trường tư thục/tôn giáo/nước ngoài = `""` (bỏ dòng cơ quan chủ quản trên lý lịch, vì mẫu ghi “nếu có”).
  Nguồn: Wikipedia tiếng Việt (danh sách trường đại học…) đối chiếu số liệu báo chí, tra tháng 10/2026, tên Bộ theo cơ cấu 2025. **Chưa có xác nhận chính thức của từng trường** — rà lại khi triển khai; dòng `|VIẾT TẮT|Tên cũ;…` cho phép thêm viết tắt/tên cũ.
- `agencyOfInstitution(text)`: khớp theo tên nơi công tác (`basic.workUnit`): trùng hẳn → tên trường nằm trong văn bản (lấy tên dài nhất) → viết tắt đứng riêng (viết tắt trùng giữa 2 cơ quan thì bỏ). `normName` mở “ĐH/TP/TPHCM/HCM”. Trả `null` nếu không nhận ra → dùng `School.ministry` mặc định.
- Dùng ở `api/export` (PDF + Word) và gợi ý dưới ô “Đơn vị công tác” (`agencyHint` trong `profile-editor.tsx`). Tên trường trong danh bạ dạng “Trường Đại học X, ĐHQG-HCM” cần gõ đủ hậu tố mới khớp.
- Trường tỉnh/thành: tên UBND theo đơn vị hành chính sau sáp nhập 2025 (34 tỉnh/thành) — cần xác nhận.
- **Gợi ý khi gõ “Đơn vị công tác”**: `SuggestInput` (`components/ui/inputs.tsx`) + `suggestInstitutions()` (`lib/universities.ts`). Mọi từ gõ phải có trong tên trường (không phân biệt dấu/hoa thường, hiểu ĐH/TP/HCM, viết tắt, tên cũ); hiện tối đa 8 gợi ý kèm cơ quan chủ quản, chọn bằng chuột hoặc ↑↓ + Enter. Vẫn nhập tự do được nếu trường không có trong danh bạ.

## 8.13 Phân quyền 4 vai trò (nhánh `feat/rbac`, gói 1)

| Vai trò | Cấp bằng | Xem được | Làm được |
|---|---|---|---|
| `user` | mặc định | hồ sơ của mình | như trước |
| `manager` (quản lý đơn vị) | admin trường cấp trong “Phân quyền” (khoa, tuỳ chọn bộ môn) → `User.scope` | giảng viên trong phạm vi; **thông tin cá nhân bị ẩn** | xem danh sách/hồ sơ/công bố/thống kê/báo cáo/xuất CV (đã ẩn) của đơn vị |
| `admin` (admin trường) | `ADMIN_EMAILS` hoặc admin khác cấp | cả trường, thông tin cá nhân đủ (mỗi lần xem ghi nhật ký `view:profile`) | khoá/mở khoá, phân quyền, ghép cặp, SJR, nhật ký |
| `developer` | `DEVELOPER_EMAILS` (ưu tiên hơn `ADMIN_EMAILS`) | **không có** danh sách/hồ sơ giảng viên; chỉ số liệu theo trường (`api/admin/system`) | quản lý dữ liệu SJR dùng chung |

- **Một nơi duy nhất** quyết định ai xem ai: `lib/access.ts` (`canView`, `inScope`, `maskProfile`, `SENSITIVE_BASIC`, `seesSensitive`). `allRows(db, viewer)` (`lib/admin.ts`) lọc theo viewer — mọi route quản lý phải truyền `me`, không còn truyền `schoolId`.
- Thông tin nhạy cảm bị ẩn với quản lý: `birthDate, citizenId, citizenIssuedDate/Place, phoneOffice/Home/Mobile, fax, address, addressMapUrl` (cả trong hộp thoại hồ sơ lẫn PDF/Word xuất).
- Route: `apiUser({ roles: [...] })`, `adminSensitive(roles)`; `requireConsolePage()` cho trang `/admin`. Thẻ của trang quản trị theo vai trò: `consoleTabsFor()` (`lib/nav-tabs.ts`).
- Phạm vi bộ môn so khớp theo chữ (không phân biệt dấu/hoa thường) vì **Bộ môn vẫn là ô gõ tự do**; giao diện phân quyền gợi ý bộ môn từ dữ liệu hiện có. Danh sách bộ môn chuẩn do admin trường quản lý là việc của gói 2.
- Kiểm thử: `node scripts/e2e6.mjs` (50 bước; cần `DEVELOPER_EMAILS=dev.test@hcmute.edu.vn` cùng các biến của e2e4). Các bộ e2e4 đã đổi nút “Quyền admin” → “Phân quyền”.
- Còn lại (gói 2–4): trang quản lý trường (khoa, bộ môn chuẩn, Bộ chủ quản trong DB), cấp quyền hỗ trợ tạm thời cho developer, mỗi trường một bản riêng, mã hoá trường nhạy cảm. Hiện dữ liệu SJR do cả admin và developer nạp được (dùng chung mọi trường).
- **Triển khai**: trước khi gộp vào `main`, đặt `DEVELOPER_EMAILS` trên Vercel và (nếu muốn không còn xem được dữ liệu) gỡ email của nhà phát triển khỏi `ADMIN_EMAILS` sau khi đã cấp admin cho người của trường. Vai trò lưu trong `data jsonb` nên không cần đổi schema.

## 8.14 Cài đặt trường (gói 2a, nhánh `feat/rbac`)

- Admin trường tự quản lý **cơ quan chủ quản, danh sách khoa, bộ môn chuẩn của từng khoa** ở thẻ “Cài đặt trường” (`components/admin/school-settings.tsx`, `api/admin/school`); lưu trong bảng mới **`school_settings`** (`DB.settings`, khoá = id trường; chạy lại `supabase/schema.sql`). Thiếu bảng thì hệ thống dùng mặc định trong code, chỉ lỗi khi lưu.
- Mọi nơi cần khoa/bộ môn/Bộ phải đọc qua `effectiveSchool(db, schoolId)` (`lib/school-config.ts`), **không** đọc thẳng `School` trong `lib/schools.ts` (đó chỉ là mặc định).
- Khoa đang có giảng viên không xoá được (422). Khoa có danh sách bộ môn chuẩn thì hồ sơ phải chọn trong danh sách (server từ chối 422; giá trị cũ giữ nguyên nếu không đổi); khoa chưa có danh sách thì nhập tự do. `ProfileEditor` nhận `departments`.
- Cơ quan chủ quản ưu tiên: tên nơi công tác nhận ra trong danh bạ (`lib/universities.ts`) → cấu hình của trường (`settings.ministry`, `""` = không có, `null` khi lưu = quay về mặc định) → `School.ministry` trong code.
- `scripts/mock-supabase.mjs` đã thêm bảng `school_settings`. `e2e6` nay 70 bước (thêm phần cài đặt trường).

## 8.15 Hỗ trợ kỹ thuật tạm thời cho nhà phát triển (gói 2b)

- Admin trường bật ở “Cài đặt trường → Hỗ trợ kỹ thuật tạm thời” (8/24/72 giờ, thu hồi bất cứ lúc nào): `api/admin/support` (POST/DELETE, `adminSensitive`), lưu `SchoolSettings.supportUntil/supportBy`.
- Trong thời hạn, developer có thể xem danh sách/hồ sơ/công bố/thống kê/xuất CV của trường đó **ở chế độ ẩn thông tin cá nhân** (như quản lý đơn vị); **không** khoá, phân quyền, đọc nhật ký hay cài đặt trường. Mỗi lần xem hồ sơ ghi nhật ký `view:profile` (kèm `AuditEntry.schoolId` để admin trường thấy). Hết hạn tự tắt (kiểm tra thời gian mỗi request).
- Cài đặt: `getAuth()` (`lib/session.ts`) gán `User.supportSchools` lúc chạy cho developer (không lưu DB); `apiUser({ roles, support: true })` cho phép developer khi có trường đang bật; `canView`/`canManageUsers` (`lib/access.ts`) dựa vào `supportSchools`. Tài khoản developer không bao giờ nằm trong danh sách hồ sơ.
- Thẻ “Người dùng & hồ sơ” chỉ hiện cho developer khi đang được hỗ trợ (`consoleTabsFor(role, support)`).
- `e2e6` nay 85 bước. Chưa kiểm thử được việc **hết hạn** theo thời gian thật (chỉ kiểm tra cấp/thu hồi và hạn hợp lệ 1–72 giờ).

## 8.16 Mở rộng quy mô — đọc dữ liệu theo phạm vi (nhánh `feat/scale-db`, bước 1)

- **Không còn đọc cả bảng mỗi request.** `readDb(scope)` / `mutateDb(fn, scope)` (`lib/db.ts`, kiểu `Scope`) chỉ tải đúng phần cần:
  `{ userId }` (1 người + hồ sơ), `{ email }`, `{ userIds }`, `{ schoolId }` (cả trường, dùng cho admin/quản lý qua `schoolScope(me)` trong `lib/admin.ts`),
  `{ none: true }` (chỉ cấu hình trường — dùng khi chỉ cần ghi nhật ký), kèm `notifications` / `notificationIds` / `audit`.
  Không truyền scope = tải TOÀN BỘ (chỉ còn `api/admin/system`). **Không bao giờ để phạm vi rỗng**: `isFull` so sánh với `undefined` nên `userId: ""` không rơi vào "đọc hết".
- Số đo (mock, 2.000 giảng viên, `node scripts/bench-scale.mjs`): giảng viên mở trang/API hồ sơ đọc **3–5 dòng** (trước đây ~6.000); admin liệt kê một trường 1.600 người đọc ~3.200 dòng (tăng theo quy mô trường, chưa phân trang).
- Cú pháp lọc PostgREST mới (`id=eq`, `id=in.(…)`, `data->>x=eq`, `data->>x=is.null`, `order=data->>x.desc`) đã được **Supabase thật chấp nhận** (kiểm tra bằng khoá anon, bảng có RLS nên trả `[]`). `mock-supabase.mjs` hiểu các bộ lọc này và có `/__stats` (số dòng đọc) + `/__reset`.
- Thông báo ghép cặp dùng id cố định `match-<người nhận>-<người được gợi ý>` (chống gửi trùng mà không cần tải cả bảng thông báo). Thông báo của một người chỉ tải 200 dòng mới nhất; nhật ký chỉ tải 1000 dòng mới nhất khi đã thu hẹp phạm vi.
- Chỉ mục mới trong `supabase/schema.sql`: `users_school_idx`, `users_email_plain_idx` (chạy trên Supabase thật; chưa có chỉ mục thì vẫn chạy đúng, chỉ chậm khi nhiều người dùng).
- Tài khoản cũ chưa có `schoolId` được coi là trường mặc định (truy vấn `is.null`); người dùng có `schoolId` không còn trong danh sách trường không được tính vào trường mặc định khi đọc theo trường.

## 8.17 Mở rộng quy mô — SJR gọn, kiểm tra sức khoẻ (nhánh `feat/scale-db`, bước 2 và 4)

- **SJR: một hàng mỗi tạp chí** (trước đây mỗi ISSN và mỗi tên một hàng, lặp lại toàn bộ dữ liệu: 85.919 hàng cho 32.299 tạp chí = 39 MB/năm).
  `toIndexRows` (`lib/sjr-parse.ts`) tạo hàng có khoá `<năm>:<ISSN đầu>` (không có ISSN: `<năm>:t:<tên chuẩn hoá>`) kèm `t` (tên chuẩn hoá) và `i2` (ISSN thứ hai).
  `lookup` (`lib/sjr.ts`): khoá chính theo ISSN/tên → nếu không thấy thì tra theo `i2` rồi `t` (có chỉ mục `sjr_t_idx`, `sjr_i2_idx` trong `supabase/schema.sql`). **Tra được cả bố cục cũ lẫn mới.**
- **Nén dữ liệu cũ**: `compactYear` (`api/admin/sjr/compact`, nút “Nén” cạnh từng năm ở tab Dữ liệu SJR — admin hoặc developer). Chạy từng trang bằng con trỏ, **chạy lại được**. An toàn: chỉ xoá hàng thừa khi hàng chính cùng tạp chí tồn tại và trùng tên (hai tạp chí dùng chung ISSN không bị mất); tra hàng chính theo lô 80 khoá (URL không vượt giới hạn).
- **Dung lượng sau khi nén**: ước tính ~20 MB/năm (giảm ~một nửa; mình chưa đo thật). Lưu ý PostgreSQL **không trả dung lượng ngay khi xoá**: file chỉ nhỏ lại sau `VACUUM FULL public.sjr_journals;` (khoá bảng vài giây), nếu không thì chỗ trống được dùng lại cho dữ liệu năm sau.
- **`/api/health`** (công khai, không lộ dữ liệu): trả `{ok, db, at}` sau một truy vấn 1 dòng (`pingDb`); 503 khi mất kết nối. Đặt lịch gọi định kỳ (cron-job.org…) để Supabase gói Free không tự dừng.
- Kiểm thử: `node scripts/e2e7.mjs` (31 bước; cần mock Supabase **sạch**). `e2e4` đã đổi kỳ vọng số hàng SJR (3 tạp chí → 3 hàng).
- **Chưa làm**: PDF bài báo sang kho ngoài (chờ chọn Cloudflare R2 hay Google Drive); phân trang danh sách admin (admin liệt kê một trường lớn vẫn đọc cả trường); dữ liệu SJR dạng file tĩnh trên CDN.

## 8.18 Kho file PDF trên Cloudflare R2 (nhánh `feat/r2-storage`)

- `lib/storage.ts` chọn kho theo cấu hình (`storageDriver()`): **R2** (đủ `R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY/R2_BUCKET`) → Supabase Storage → thư mục cục bộ. Chưa đặt biến R2 thì web chạy như cũ.
- R2: `lib/r2.ts` + `lib/sigv4.ts` (URL ký sẵn AWS SigV4, không thêm dependency; **kiểm chứng bằng ví dụ chính thức của AWS**: `node scripts/test-sigv4.mjs`).
  Trình duyệt PUT thẳng lên R2; URL tải lên ký kèm `content-type` + `content-length` đã khai báo (R2 từ chối nếu khác) và sống 15 phút; URL xem sống 2 phút, hiển thị inline; xoá do máy chủ gọi. Bucket để riêng tư; quyền xem vẫn do `/api/files` kiểm tra (không đổi).
- **Giới hạn mềm** (mọi kho): mỗi file ≤ 10MB (`MAX_BYTES`), mỗi giảng viên ≤ 30 file đính kèm (`MAX_FILES_PER_USER`, đếm theo công bố có `fileId`, trả 422).
- Chuyển file cũ: `node --env-file=.env.local scripts/migrate-storage-to-r2.mjs [--dry-run]` (giữ nguyên đường dẫn, kiểm tra kích thước, không xoá nguồn, chạy lại được). **Chuyển file TRƯỚC khi đặt biến R2 trên Vercel.** Hướng dẫn từng bước: `docs/huong-dan-cloudflare-r2.md`.
- Kiểm thử: `scripts/mock-r2.mjs` (R2 giả lập **tự kiểm tra chữ ký**: sai kích thước/loại/đường dẫn/hết hạn → 403, có CORS) + `e2e8.mjs` (26 bước; cần mock Supabase sạch, mock R2, biến `R2_*` trỏ `R2_ENDPOINT=http://localhost:54330`) + `e2e9.mjs` (8 bước công cụ chuyển file; không cần app). `mock-supabase.mjs` thêm liệt kê/tải file qua khoá dịch vụ.
- Chưa kiểm thử với R2 thật (cần tài khoản Cloudflare của bạn). CORS của bucket phải cho phép địa chỉ web (xem hướng dẫn).

## 8.19 Dữ liệu SJR trên Cloudflare R2 (nhánh `feat/sjr-r2`)

- **Bật khi đã đặt đủ biến `R2_*`** (cùng điều kiện với kho PDF): `sjrDriver()` (`lib/sjr.ts`) = `"r2"`; không có R2 thì giữ nguyên bố cục cũ (Supabase `sjr_journals` / file cục bộ) — gỡ biến R2 là quay về được.
- **Bố cục**: `sjr/manifest.json` ({năm → số tạp chí, thời điểm}) + `sjr/<năm>/<3 hex>.json`, **1024 tệp mỗi năm** (~24 MB cho ~32.000 tạp chí). Tệp = `{ khoá tra cứu → tạp chí }`; khoá `i:<ISSN>` (mọi ISSN) và `t:<tên chuẩn hoá>`;
  tệp chứa khoá do băm FNV-1a chọn (`shardName`, `buildShards` trong `lib/sjr-parse.ts` — dùng chung trình duyệt/máy chủ, **đổi hàm băm hay SHARD_COUNT là làm hỏng dữ liệu đã nạp**).
- **Nạp**: trình duyệt đọc CSV, dựng đủ 1024 tệp, xin URL ký sẵn ở `api/admin/sjr/upload-urls` (mỗi URL chỉ ghi đúng một tệp, đúng loại + kích thước) và PUT **thẳng lên R2**; cuối cùng `POST api/admin/sjr {done,total}` kiểm tra rồi ghi manifest (`recordYear`). Nạp lại cùng năm = thay toàn bộ tệp của năm đó.
- **Tra**: `lookup` đọc đúng **một** tệp nhỏ (~25 KB) cho ISSN và/hoặc một cho tên; ISSN thắng tên; nhớ tối đa 300 tệp trong bộ nhớ 5 phút, manifest 60 giây (nên sau khi chuyển dữ liệu từ ngoài có thể mất tới 1 phút mới thấy năm mới). Thứ tự năm như cũ (năm công bố → năm khác đã nạp).
- Tab “Dữ liệu SJR” ở chế độ R2 **không có nút “Nén”** (chỉ cần cho bố cục cũ). Không còn tốn dung lượng Supabase cho SJR.
- **Chuyển dữ liệu cũ**: `node --env-file=.env.local scripts/migrate-sjr-to-r2.mjs [--dry-run] [--year=2024]` (chỉ đọc Supabase, không xoá; chạy lại được). **Phải chạy TRƯỚC khi gộp nhánh/đưa lên Vercel**, nếu không web sẽ thấy manifest rỗng và không tra được Q.
  Dữ liệu thật (đo ngày 12/11/2026): 85.919 hàng Supabase → 32.311 tạp chí → 1024 tệp, 24,2 MB. Xoá bảng `sjr_journals` chỉ sau khi đã kiểm tra tra Q ổn vài ngày (rồi `VACUUM FULL public.sjr_journals;`).
- Kiểm thử: `node scripts/e2e10.mjs` (34 bước; cần mock Supabase sạch + mock R2 + biến `R2_*` trỏ mock, xem e2e8). `e2e7`/`e2e4` (bố cục cũ) phải chạy với **`R2_*` để trống** (`R2_ACCOUNT_ID= R2_ACCESS_KEY_ID= R2_SECRET_ACCESS_KEY= R2_BUCKET= R2_ENDPOINT=`), vì `.env.local` có khoá R2 thật. `mock-supabase` `/__reset` chỉ xoá thống kê, không xoá dữ liệu: muốn "sạch" phải khởi động lại mock.

### Tra Q: chính xác và nhanh (cùng nhánh `feat/sjr-r2`)

- **Tốc độ** (đo bằng `node scripts/bench-lookup.mjs`, mock có trễ 80 ms/lần gọi, 32.000 tạp chí): tệp chưa nhớ **318 → 109 ms**, tra lặp lại **221 → 4 ms**. Cách làm: (1) `api/sjr/lookup` dùng `lightAuth()` (`lib/session.ts`) — chỉ kiểm tra chữ ký phiên, tình trạng duyệt nhớ 30 giây, chạy **song song** với việc tra (nếu không được phép thì bỏ kết quả); (2) `findR2` đọc mọi tệp cần (ISSN + tên) **cùng lúc**, chỉ thử các dạng tên phụ ở vòng 2; (3) `r2Shard` nhớ **Promise** nên nhiều yêu cầu cùng lúc dùng chung một lần đọc R2 (30 yêu cầu → 1 lần đọc); (4) khi không thấy ở năm ưu tiên mới thử các năm còn lại **đồng thời**; (5) kết quả tìm thấy có `Cache-Control: private, max-age=120` (không thấy thì `no-store`).
- **Độ chính xác**: ISSN tách được từ chuỗi bất kỳ ("ISSN: 0028-0836 (print), 1476-4687") và thử mọi ISSN (`extractIssns`); ISSN thắng tên; `issnValid` (mod 11) để báo "ISSN gõ sai"; tên có nhiều dạng (`titleVariants`: bỏ "(Print)/(London)", bỏ "the") — chỉ mục có **khoá phụ** cho các dạng này nhưng khoá phụ mà ≥ 2 tạp chí cùng muốn thì **bị bỏ** (thà không thấy còn hơn tra nhầm), khoá chính luôn thắng; chọn năm theo **khoảng cách gần nhất tới năm công bố** (bằng nhau thì năm cũ hơn). API trả thêm `matchedBy` (ISSN/tên) và `issnValid`; giao diện nhắc đối chiếu tên khi chỉ khớp theo tên.
- **Đổi `buildShards`/`titleVariants` thì phải chạy lại `migrate-sjr-to-r2.mjs`** (hoặc nạp lại CSV) để chỉ mục có khoá phụ mới.
- Kiểm thử: `node scripts/e2e11.mjs` (33 bước) ngoài `e2e10`. Lưu ý khi ghi file bằng script: dấu `\` trong regex dễ bị mất — luôn kiểm tra lại sau khi sinh mã.

### Nạp nhiều năm một lượt + trạng thái thực tế (nhánh `feat/sjr-r2`)

- **Đã chuyển dữ liệu thật (12/11/2026)**: SJR 2024 (32.311 tạp chí, 1024 tệp, 24,4 MB) đã ghi lên R2 thật và kiểm tra lại (đọc đủ 1024/1024 tệp, tra thử Nature/Lancet/IEEE Access/Scientific Reports đúng). **Supabase vẫn giữ nguyên bản cũ** (bảng `sjr_journals`) làm dự phòng — chỉ xoá sau khi web chạy ổn vài ngày.
- Tab “Dữ liệu SJR” (`components/admin/sjr-tab.tsx`, tách khỏi `admin-console.tsx`): **chọn nhiều tệp CSV cùng lúc**; năm tự nhận từ tiêu đề cột “Total Docs. (YYYY)” (`detectYear`) rồi đến tên tệp (`yearFromName`), sửa được bằng ô chọn năm từng tệp. Tệp lỗi báo ngay; chặn nạp khi thiếu năm hoặc hai tệp trùng năm; năm đã có dữ liệu → cảnh báo vàng + hộp xác nhận “sẽ bị THAY THẾ”; nạp lần lượt từng năm, dừng ngay khi có lỗi (các tệp còn lại giữ nguyên để thử lại).
- Lỗi R2 tạm thời không còn bị coi là “chưa nạp dữ liệu”: manifest dùng bản đã nhớ (thử lại sau 10 giây), tra cứu lỗi trả 503 kèm lời nhắn nhập Q thủ công.
- SCImago **chặn tải tự động (Cloudflare 403, thử lại 12/11/2026)** nên vẫn phải tải CSV bằng trình duyệt rồi nạp ở đây.
- Kiểm thử: `e2e12` (23 bước, nạp nhiều tệp) cùng `e2e10`/`e2e11`. Giao diện có hộp xác nhận (`window.confirm`) nên mọi e2e nạp lại năm đã có phải xử lý hộp thoại (`page.on("dialog", ...)`). App nhớ manifest 60 giây: chạy nhiều bộ e2e liên tiếp trên mock mới thì nên khởi động lại app hoặc dùng `dialog` handler.

## 8.20 Thẻ “Thông tin cơ bản” gọn trong một màn hình (nhánh `feat/compact-basic-form`)

- `profile-editor.tsx` (`basicTab`): lưới 12 cột, `gap-x-4 gap-y-3.5`, **6 hàng thay vì 7**, mỗi ô rộng vừa nội dung: hàng 1 Họ tên(3) · Giới tính(2) · Ngày sinh(2) · Dân tộc(2) · Số CCCD(3); hàng 2 Nơi sinh(3) · Quê quán(3) · Ngày cấp CCCD(2) · Nơi cấp CCCD(4); hàng 3 Chức vụ · Khoa · Bộ môn (4/4/4); hàng 4 Đơn vị công tác(8) · Email(4); hàng 5 Địa chỉ(12); hàng 6 bốn ô điện thoại/fax (3 mỗi ô).
- Quy tắc khi sửa lưới: **ô nhập chỉ nên rộng ≥ 2/12** (ở 1280px, 1 cột ≈ 62px nên 2 cột ≈ 144px mới đủ cho ngày dd/mm/yyyy); nhãn dài (vd. “Chức vụ (hiện tại hoặc trước khi nghỉ hưu)”, được e2e2 tìm theo nguyên văn) phải ở ô ≥ 4 cột. Nhãn “Ngày sinh” thay cho “Ngày, tháng, năm sinh” (lý lịch xuất ra vẫn dùng nhãn đầy đủ).
- Đã chụp ở 1280px và 1800px: không nhãn nào tràn; ở 1280×900 toàn bộ thẻ nằm trọn trong một màn hình, không phải cuộn.
- **Hộp thoại thêm/sửa** (`record-modal.tsx`): lưới 12 cột; `FieldDef.cols` (2–9, 12) đặt độ rộng từng ô, mặc định 6 (nửa hàng) / 12 (textarea, `span: 2`). Ô chỉ cần vài ký tự (năm, tháng, đơn vị tiền, ngày) để hẹp (3–4 cột), nhãn/ô chữ dài thì rộng (7–12 cột). Đề tài: 5 hàng → 3; công tác, giải thưởng, học vị, học hàm cũng bớt 1–2 hàng.
- Biểu mẫu công bố nhập thủ công (`PublicationModal`) cũng dùng lưới 12 cột (Loại 4 · Hình thức 8 / Tên bài 12 / Tác giả 12 / Tên tạp chí 8 · Tháng 2 · Năm 2 / ISSN 3 · DOI 5 · Liên kết 4). **Khi thêm khối `col-span-2` vào các lưới này phải đổi thành `col-span-12`** (lưới cũ 2 cột đã thành 12 cột).
- Thẻ “Thông tin bổ sung”: hàng công tắc cuối cùng tự trải hết hàng khi số mục lẻ (`last:odd:col-span-2`), không còn ô xám trống.

## 8.21 Trang đăng nhập kiểu Facebook + ảnh nền của trường

- `app/login/page.tsx`: nền xám nhạt (`bg-subtle`), bên trái logo + tên trường + câu giới thiệu, bên phải thẻ trắng nổi (nút Google; ô chọn trường khi có nhiều trường; form đăng nhập thử khi `ALLOW_DEMO_LOGIN`). **Không còn** dòng “Dùng email trường @… hoặc Gmail cá nhân” và dòng mô tả “Tải CV có sẵn để AI tự điền…”.
- **Ảnh nền theo từng trường**: `School.cover` (`lib/schools.ts`), file trong `public/brand/` (HCMUTE: `hcmute-cover.webp`, đổi từ PNG 572KB sang WebP 96KB bằng sharp). Ảnh phủ kín trang (`object-cover object-bottom`), làm mờ nhẹ (`blur-[2px]`) và phủ lớp trắng mờ để giữ giao diện sáng + chữ đọc được. Trường không khai báo `cover` thì chỉ có nền xám nhạt.
- Ảnh gốc chỉ 678×452 nên phóng to trên màn hình lớn sẽ mờ — đó là lý do cần làm mờ/phủ trắng; nếu có ảnh ≥ 1920px thì thay file và có thể bớt mờ. File `hcmute-cover.webp` đã **cắt bỏ 52px phía trên** của ảnh gốc (678×400) để không còn dấu “UTE.tv” ở góc; không vẽ đè/xoá chữ. Ảnh thuộc kênh UTE.tv: cần chắc nhà trường có quyền dùng.
- Khi thêm trường mới: chép ảnh vào `public/brand/<id>-cover.webp` và đặt `cover` (không bắt buộc). Ảnh đầu tiên trên trang login là ảnh nền, nên e2e tìm logo bằng `img[alt^="Logo"]`.

## 8.22 Rà soát trải nghiệm & vá rủi ro (nhánh `feat/ux-audit`)

- **Trang hệ thống bằng tiếng Việt, cùng thiết kế**: `app/not-found.tsx` (404), `app/error.tsx` + `app/(app)/error.tsx` (dùng chung `components/ui/error-view.tsx`: nút Thử lại, mã lỗi `digest`; tự gọi `/api/health` để nói đúng "không kết nối được cơ sở dữ liệu" vì bản production giấu nội dung lỗi gốc), `app/global-error.tsx`, `app/(app)/loading.tsx` (khung xương khi chuyển trang).
- **`getAuth()` không còn nuốt lỗi CSDL**: chỉ JWT hỏng/hết hạn mới là "chưa đăng nhập"; lỗi đọc DB ném tiếp để tới trang lỗi. Trước đây Supabase tạm dừng → người dùng bị đẩy về trang đăng nhập mà không hiểu vì sao. API route gặp lỗi DB sẽ trả 500 (client đã có `.json().catch`).
- **`api/profile` PUT làm sạch đầu vào** (`clean`, `cleanBasic`, `arr`): chỉ giữ chuỗi (≤ 4000 ký tự), số hữu hạn, boolean, mảng/đối tượng thuần sâu ≤ 4 cấp; mỗi danh sách ≤ 400 dòng; mỗi dòng luôn có `id` chuỗi; `gender`/`academicTitle` ép về giá trị hợp lệ; `extra` dựng lại từng trường. Chặn dữ liệu kiểu lạ lọt vào DB làm hỏng hiển thị/xuất lý lịch.
- `api/auth/callback`: mọi lỗi mạng/JSON khi gọi Google → quay về `/login?error=…` (không còn 500). `cv-import`: bắt lỗi 401/mạng khi lưu, giữ kết quả bóc tách trên trang.
- **Giao diện**: `--fg-faint` đổi `#7b8ca6` → `#5f7294` (tương phản 3,4 → 4,8:1, đạt AA); nút chính hover `bg-accent-strong` (thống nhất với trang đăng nhập); hộp thoại có hiệu ứng `modal-in`/`overlay-in`, tự nhận tiêu điểm khi mở và trả tiêu điểm khi đóng; thông báo nổi có `toast-in`; mọi `animation` tắt khi `prefers-reduced-motion`. Bảng trống (`RecordTable`) gợi ý bước tiếp theo khi bảng sửa được. Menu "Thêm" ở thẻ Đào tạo đóng khi bấm ra ngoài/Esc.
- **`SearchSelect` dùng được bằng bàn phím**: ↑↓ chọn, Enter xác nhận, ↑/↓ trên nút mở danh sách; `role="option"` vẫn nằm trên `<button>` (e2e tìm `[role="option"]:text-is(...)`), có `aria-activedescendant`. `DateInput` bọc `showPicker()` trong try/catch.
- Kiểm thử sau đợt này: e2e 31, e2e2 36, e2e3 15, e2e4 54, e2e5 22, e2e6 85 — đều đạt.
- **Chưa làm (đề xuất)**: gộp hai lần đọc DB mỗi lượt điều hướng (layout + page) bằng `React.cache` theo phạm vi; phân trang bảng admin; bỏ `window.confirm` ở xoá dòng để dùng hộp thoại cùng phong cách; thu gọn hộp thoại "còn thay đổi chưa lưu" bằng tự lưu nháp.

## 8.23 Chuyển thẻ tức thì (nhánh `perf/instant-tabs`)

- **Nguyên nhân khựng**: đổi `?tab=` bằng `router.replace` bị Next.js coi là điều hướng → máy chủ dựng lại cả trang (layout + page đọc CSDL 2 lần) dù dữ liệu không đổi. Đo (mock trễ 80 ms/lần gọi): mỗi lần đổi thẻ **1 yêu cầu RSC, trung vị 412 ms**.
- **Cách sửa**: `replaceUrl()` (`components/ui/use-url-tab.ts`) = `window.history.replaceState(null, "", url)`. Next.js đồng bộ nó vào `useSearchParams`/`usePathname` nên giao diện đổi ngay mà **không có yêu cầu nào** → **95 ms, 0 yêu cầu**. Dùng ở: thẻ con thanh bên (`app-shell.tsx`, `onClick` chặn điều hướng khi cùng trang, giữ `<Link>` cho Ctrl/chuột giữa), `ProfileEditor.setTab` và hộp thoại "chưa lưu", `useUrlTab` (thẻ admin).
- **Bẫy**: phải truyền `state = null`. Truyền lại `history.state` hiện có (có cờ `__NA` của Next) làm Next bỏ qua việc đồng bộ → giao diện không đổi thẻ.
- Chuyển **trang** (Tổng quan ↔ Hồ sơ ↔ Xuất…) vẫn là điều hướng thật qua máy chủ (dữ liệu khác nhau); đã có `loading.tsx` hiện khung xương ngay. Muốn nhanh hơn nữa: gộp 2 lần đọc CSDL mỗi lượt (layout + page) bằng `React.cache`.
- Đo lại: `node scripts/bench-tabs.mjs` (mock `MOCK_DELAY_MS=80`, bản production).

## 8.24 Hiệu ứng khi chuyển thẻ (nhánh `fix/tab-animation`)

- **Lỗi**: `Reveal` chỉ chạy một lần khi gắn vào trang. Trong Hồ sơ khoa học khung `Reveal` không có `key` nên đổi thẻ chỉ thay nội dung, **không có hiệu ứng** (trang Admin đã có `key={tab}` nên có). Quy tắc: **mọi vùng nội dung đổi theo thẻ phải bọc `<Reveal key={tab} fast>`**.
- `Reveal` có thêm `fast` (0,25 giây, trượt 8px) cho nội dung đổi liên tục; mặc định vẫn 0,7 giây/24px cho hiệu ứng khi cuộn trang. Dùng `fast` ở: `profile-editor.tsx`, `admin-console.tsx`, `admin-overview.tsx`.
- **Giảm chuyển động của hệ điều hành** (Windows "Show animations" tắt…): hiệu ứng tắt có chủ đích; `motion-reduce:opacity-100 motion-reduce:translate-y-0` ép hiện ngay nên không còn chớp một khung trong suốt. Nếu người dùng báo "không có animation" mà mã đúng, hỏi họ về thiết lập này trước tiên.
- Kiểm thử: `node scripts/check-tab-anim.mjs` (lấy mẫu độ mờ sau khi bấm thẻ; chế độ thường phải xuống < 0,9 rồi về 1; chế độ giảm chuyển động phải luôn 1).

## 8.25 Kiểm tra xuất dữ liệu của admin trường và trưởng khoa

- `node scripts/e2e13.mjs` (22 bước, mock Supabase sạch): xác nhận admin trường và quản lý đơn vị (trưởng khoa) xuất được **CSV danh sách giảng viên, CSV công bố, CSV báo cáo NCKH (quý/tháng, khoa/bộ môn), PDF và Word lý lịch**.
- Phạm vi: admin thấy cả trường; trưởng khoa **chỉ thấy khoa mình** ở mọi tệp (CSV, PDF, Word, thống kê), khoa khác → 404; giảng viên thường → 401. Lý lịch PDF/Word của trưởng khoa **ẩn** điện thoại, địa chỉ, ngày sinh; của admin thì đủ.
- **Mẫu lý lịch Phụ lục III không có số CCCD** (PDF và Word) — không phải lỗi; CCCD chỉ có trong hồ sơ trên web (admin xem được, trưởng khoa bị ẩn). CSV danh sách giảng viên cố ý chỉ gồm họ tên + thông tin căn bản (không email/điện thoại), UTF-8 có BOM để Excel đọc đúng dấu.
- Mỗi lần xuất ghi nhật ký (`export:users-csv`, `export:publications-csv`, `export:cv-pdf|docx` khi xuất hồ sơ người khác).

## 8.26 Sao lưu tự động lên Google Drive (nhánh `feat/drive-backup`)

- **Làm gì**: Vercel Cron (`vercel.json`) gọi `GET /api/cron/backup?part=db` (Chủ nhật 20:00 UTC) và `?part=pdf` (hằng ngày 21:00 UTC). Route kiểm tra `Authorization: Bearer $CRON_SECRET` (so sánh `timingSafeEqual`, **không** dùng cookie đăng nhập); thiếu `CRON_SECRET` hoặc khoá Drive → 503 rõ ràng, không ghi nhật ký.
- `lib/backup.ts`: `backupDb()` = một tệp JSON đầy đủ (`users, profiles, notifications, audit, settings`, `format: "llkh-backup/1"`) lên `LLKH-backup/du-lieu/`, giữ `BACKUP_KEEP` (mặc định 12) bản; **chỉ xoá bản cũ sau khi bản mới tải lên thành công** và không xoá khi bản mới có 0 tài khoản. `backupPdfs()` = chỉ sao chép PDF được hồ sơ tham chiếu (`publications[].fileId`) mà chưa có trên Drive, tối đa `BACKUP_PDF_PER_RUN` (25) file / `BACKUP_BUDGET_MS` (45 giây) mỗi lần — tăng dần, tên `<userId>__<tên>.pdf`, kho nào cũng đọc được qua `readFileBytes` (`lib/storage.ts`); file tham chiếu nhưng mất trong kho được đếm `missing`, không làm hỏng đợt.
- `lib/drive.ts`: Drive REST thuần (không thêm thư viện), OAuth refresh token của **một tài khoản** (cấp một lần bằng `scripts/google-drive-auth.mjs`, loại client "Desktop app"), quyền hẹp `drive.file` (chỉ thấy tệp ứng dụng tạo). Thử lại 3 lần khi 429/5xx; 401 → bỏ khoá đã nhớ, lấy khoá mới; refresh token hỏng → thông báo rõ "cấp lại bằng scripts/google-drive-auth.mjs". **Consent screen để "Testing" thì refresh token hết hạn sau 7 ngày** — phải Internal hoặc Publish.
- **Nhật ký**: `backup:db`, `backup:pdf` (chỉ khi có việc), `backup:fail` với actor `he-thong@sao-luu` (`actorId: "system"`); `api/admin/audit` cho **mọi admin** thấy dòng của "hệ thống" (không thuộc trường nào). Bản dữ liệu chứa số tổng toàn hệ thống — nếu sau này một máy chủ phục vụ nhiều trường, cần giới hạn lại.
- **Không mã hoá mặc định** (chủ dự án đã chọn): bản sao lưu có CCCD/điện thoại/địa chỉ **dạng rõ**. `BACKUP_PASSPHRASE` bật mã hoá AES-256-GCM tệp dữ liệu (`lib/backup-crypto.ts`, đuôi `.json.enc`; PDF không mã hoá).
- **Khôi phục**: `node --env-file=.env.local scripts/restore-backup.mjs <tệp> [--apply] [--passphrase=…]` — mặc định chỉ xem trước (không in thông tin cá nhân); `--apply` ghi theo `id` (đè dòng trùng, giữ dòng khác, chạy lại an toàn); từ chối bản không có tài khoản. Chưa có công cụ nạp lại PDF vào R2.
- Kiểm thử: `node --env-file=.env.local scripts/e2e14.mjs` (38 bước). Cần mock Supabase sạch :54321, **mock Supabase thứ hai :54322** (đích khôi phục), `scripts/mock-drive.mjs` :54340 và app chạy với `CRON_SECRET=test-cron-secret GOOGLE_DRIVE_CLIENT_ID=mock-client GOOGLE_DRIVE_CLIENT_SECRET=mock-secret GOOGLE_DRIVE_REFRESH_TOKEN=mock-refresh GOOGLE_TOKEN_URL=http://localhost:54340/token GOOGLE_DRIVE_API=http://localhost:54340/drive/v3 GOOGLE_DRIVE_UPLOAD=http://localhost:54340/upload/drive/v3 BACKUP_KEEP=2 BACKUP_PDF_PER_RUN=2` (R2_* để trống). `--env-file` chỉ để lấy `ADMIN_EMAILS`.
- Hướng dẫn cho người triển khai (Google Cloud, Vercel, chạy thử, khôi phục): `docs/huong-dan-sao-luu-google-drive.md`. **Chưa kiểm thử với Google Drive thật** (cần tài khoản của trường cấp quyền).

## 8.27 Máy chủ đặt cạnh cơ sở dữ liệu (nhánh `perf/region-hnd1`)

- **Nguyên nhân app chậm**: Supabase ở **Tokyo (ap-northeast-1)** nhưng hàm Vercel chạy mặc định ở **Washington (iad1)** → mỗi truy vấn vượt Thái Bình Dương (~150–200 ms/lượt), một trang có nhiều lượt nối tiếp nên mất vài giây; `/api/health` (1 truy vấn) đo 1,3–2,8 s.
- **Sửa**: `vercel.json` `"regions": ["hnd1"]` (Tokyo — cạnh Supabase, cũng gần Việt Nam). **Đổi vùng Supabase hay vùng Vercel thì phải giữ hai bên cùng vùng.**
- `loadSb` (`lib/db.ts`): phạm vi `{ userId }` đọc tài khoản và hồ sơ **song song** (hồ sơ cùng id với tài khoản), bớt một lượt chờ mỗi lần giảng viên mở trang.
