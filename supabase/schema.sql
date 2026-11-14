-- Chạy trong Supabase → SQL Editor. Ứng dụng chỉ truy cập từ server bằng SERVICE ROLE KEY,
-- nên bật RLS và KHÔNG tạo policy nào: trình duyệt (anon key) không đọc/ghi được gì.

create table if not exists public.users (
  id   text primary key,
  data jsonb not null
);
create unique index if not exists users_email_idx on public.users ((lower(data->>'email')));

create table if not exists public.profiles (
  id   text primary key,           -- = users.id
  data jsonb not null
);

create table if not exists public.notifications (
  id   text primary key,
  data jsonb not null
);
create index if not exists notifications_user_idx on public.notifications ((data->>'userId'));

-- Chỉ mục SCImago Journal Rank (tra Q1–Q4 theo ISSN/tên tạp chí); khoá "<năm>:<ISSN>" hoặc "<năm>:t:<tên>"
create table if not exists public.sjr_journals (
  id   text primary key,
  data jsonb not null
);
alter table public.sjr_journals enable row level security;

-- Nhật ký thao tác của admin
create table if not exists public.audit_logs (
  id   text primary key,
  data jsonb not null
);
create index if not exists audit_logs_at_idx on public.audit_logs ((data->>'at'));

alter table public.audit_logs    enable row level security;
alter table public.users         enable row level security;
alter table public.profiles      enable row level security;
alter table public.notifications enable row level security;

-- Cấu hình riêng của từng trường (khoa, bộ môn chuẩn, cơ quan chủ quản); khoá = id trường
create table if not exists public.school_settings (
  id   text primary key,
  data jsonb not null
);
alter table public.school_settings enable row level security;

-- Chỉ mục phục vụ truy vấn theo điều kiện (web không còn đọc cả bảng mỗi request)
create index if not exists users_school_idx      on public.users ((data->>'schoolId'));
create index if not exists users_email_plain_idx on public.users ((data->>'email'));

-- Chỉ mục tra SJR: tên chuẩn hoá (t) và ISSN thứ hai (i2) — bố cục một-hàng-mỗi-tạp-chí
create index if not exists sjr_t_idx  on public.sjr_journals ((data->>'t'));
create index if not exists sjr_i2_idx on public.sjr_journals ((data->>'i2'));
