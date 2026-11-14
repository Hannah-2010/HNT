import "server-only";

/**
 * Google Drive (REST, không thêm thư viện). Dùng OAuth của MỘT tài khoản (refresh token cấp một lần bằng scripts/google-drive-auth.mjs)
 * với quyền hẹp `drive.file`: ứng dụng chỉ thấy các tệp/thư mục do chính nó tạo, KHÔNG đọc được phần còn lại của Drive.
 * Biến môi trường: GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN.
 * (GOOGLE_TOKEN_URL / GOOGLE_DRIVE_API / GOOGLE_DRIVE_UPLOAD chỉ để trỏ tới máy chủ giả lập khi kiểm thử.)
 */
const cfg = () => ({
  id: process.env.GOOGLE_DRIVE_CLIENT_ID ?? "",
  secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? "",
  refresh: process.env.GOOGLE_DRIVE_REFRESH_TOKEN ?? "",
  tokenUrl: process.env.GOOGLE_TOKEN_URL ?? "https://oauth2.googleapis.com/token",
  api: process.env.GOOGLE_DRIVE_API ?? "https://www.googleapis.com/drive/v3",
  upload: process.env.GOOGLE_DRIVE_UPLOAD ?? "https://www.googleapis.com/upload/drive/v3",
});

export const driveConfigured = () => {
  const c = cfg();
  return Boolean(c.id && c.secret && c.refresh);
};

let tokenCache: { value: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  if (tokenCache && tokenCache.exp > Date.now() + 60_000) return tokenCache.value;
  const c = cfg();
  const res = await fetch(c.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, refresh_token: c.refresh, grant_type: "refresh_token" }),
  });
  if (!res.ok) {
    // Không đưa nội dung phản hồi vào thông báo lỗi (tránh lộ chi tiết nhạy cảm vào nhật ký)
    throw new Error(
      res.status === 400 || res.status === 401
        ? "Google từ chối khoá truy cập Drive (refresh token hết hạn hoặc bị thu hồi). Hãy cấp lại bằng scripts/google-drive-auth.mjs."
        : `Không lấy được khoá truy cập Google Drive (${res.status}).`,
    );
  }
  const j = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error("Google không trả khoá truy cập Drive.");
  tokenCache = { value: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

/** fetch có gắn khoá, thử lại tối đa 3 lần khi gặp 429/5xx hoặc lỗi mạng. */
async function dfetch(url: string, init: RequestInit = {}): Promise<Response> {
  let last: unknown;
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${await accessToken()}` } });
      if (res.status === 401) {
        // Khoá truy cập hết hạn/bị thu hồi giữa chừng: bỏ khoá đã nhớ, lần thử sau lấy khoá mới (nếu refresh token cũng hỏng sẽ báo rõ ở accessToken)
        tokenCache = null;
        last = new Error("Google Drive từ chối khoá truy cập (401).");
        continue;
      }
      if (res.status !== 429 && res.status < 500) return res;
      last = new Error(`Google Drive trả mã ${res.status}`);
    } catch (e) {
      last = e;
      if (e instanceof Error && e.message.startsWith("Google từ chối")) throw e; // lỗi cấp quyền: thử lại cũng vô ích
    }
    await new Promise((r) => setTimeout(r, 800 * (t + 1)));
  }
  throw last instanceof Error ? last : new Error("Không kết nối được Google Drive.");
}

const FOLDER = "application/vnd.google-apps.folder";
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
const folderCache = new Map<string, string>();

export interface DriveFile {
  id: string;
  name: string;
  size?: number;
}

/** Tìm thư mục theo tên trong `parent` (hoặc gốc), chưa có thì tạo. Nhớ id trong bộ nhớ để các lần gọi sau không phải tìm lại. */
export async function ensureFolder(name: string, parent?: string): Promise<string> {
  const key = `${parent ?? "root"}/${name}`;
  const hit = folderCache.get(key);
  if (hit) return hit;
  const q = `name = '${esc(name)}' and mimeType = '${FOLDER}' and trashed = false and '${parent ?? "root"}' in parents`;
  const res = await dfetch(`${cfg().api}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=10`);
  if (!res.ok) throw new Error(`Không tìm được thư mục trên Drive (${res.status}).`);
  const found = ((await res.json()) as { files?: DriveFile[] }).files?.[0];
  if (found) {
    folderCache.set(key, found.id);
    return found.id;
  }
  const made = await dfetch(`${cfg().api}/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}) }),
  });
  if (!made.ok) throw new Error(`Không tạo được thư mục trên Drive (${made.status}).`);
  const id = ((await made.json()) as { id: string }).id;
  folderCache.set(key, id);
  return id;
}

/** Liệt kê MỌI tệp trong thư mục (tự lật trang), tuỳ chọn lọc theo tiền tố tên. */
export async function listFiles(parent: string, prefix = ""): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken = "";
  do {
    const q = `'${parent}' in parents and trashed = false${prefix ? ` and name contains '${esc(prefix)}'` : ""}`;
    const res = await dfetch(
      `${cfg().api}/files?q=${encodeURIComponent(q)}&fields=nextPageToken,files(id,name,size)&pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`,
    );
    if (!res.ok) throw new Error(`Không liệt kê được tệp trên Drive (${res.status}).`);
    const j = (await res.json()) as { files?: (Omit<DriveFile, "size"> & { size?: string })[]; nextPageToken?: string };
    for (const f of j.files ?? []) out.push({ id: f.id, name: f.name, size: f.size ? Number(f.size) : undefined });
    pageToken = j.nextPageToken ?? "";
  } while (pageToken);
  return prefix ? out.filter((f) => f.name.startsWith(prefix)) : out;
}

/** Tải một tệp lên thư mục `parent` (multipart: siêu dữ liệu + nội dung). Trả về id tệp. */
export async function uploadFile(parent: string, name: string, body: Buffer, mime: string): Promise<string> {
  const boundary = `llkh${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const meta = JSON.stringify({ name, parents: [parent] });
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`),
    body,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const res = await dfetch(`${cfg().upload}/files?uploadType=multipart&fields=id`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body: new Uint8Array(payload),
  });
  if (!res.ok) throw new Error(`Không tải được tệp lên Drive (${res.status}).`);
  return ((await res.json()) as { id: string }).id;
}

export async function deleteFile(id: string): Promise<void> {
  const res = await dfetch(`${cfg().api}/files/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`Không xoá được tệp cũ trên Drive (${res.status}).`);
}
