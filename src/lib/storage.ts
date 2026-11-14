import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { r2Configured, r2Delete, r2DownloadUrl, r2UploadUrl } from "./r2";

/**
 * Lưu file PDF đính kèm — chọn kho theo cấu hình (`storageDriver`):
 *  - R2_* đầy đủ → **Cloudflare R2** (ưu tiên: 10GB miễn phí, tải về không tốn băng thông).
 *  - SUPABASE_URL + khoá → Supabase Storage (bucket riêng tư "papers").
 *  - Không có → thư mục data/uploads (chỉ để chạy cục bộ).
 * Với R2 và Supabase, trình duyệt tải lên TRỰC TIẾP bằng URL có chữ ký để không bị giới hạn 4.5MB của hàm serverless.
 * Quy ước đường dẫn: "<userId>/<timestamp>-<random>.pdf" → dùng tiền tố userId để kiểm tra quyền.
 */
export const BUCKET = "papers";
/** Giới hạn mềm để kho không bị dùng tràn: mỗi file ≤ 10MB, mỗi giảng viên ≤ 30 file PDF. */
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_USER = 30;

export type StorageDriver = "r2" | "supabase" | "local";

const sbUrl = () => process.env.SUPABASE_URL?.replace(/\/$/, "");
export const storageDriver = (): StorageDriver =>
  r2Configured() ? "r2" : sbUrl() && process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "local";
export const storageIsRemote = () => storageDriver() !== "local";

function headers() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return {
    apikey: key,
    ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
    "Content-Type": "application/json",
  };
}

const api = (p: string) => `${sbUrl()}/storage/v1${p}`;
const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");

let bucketReady = false;
async function ensureBucket() {
  if (bucketReady) return;
  const res = await fetch(api("/bucket"), {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: MAX_BYTES }),
  });
  // 200 = tạo mới; 400/409 = đã tồn tại
  if (!res.ok && res.status !== 400 && res.status !== 409) {
    throw new Error(`Không tạo được kho lưu file (${res.status})`);
  }
  bucketReady = true;
}

export function newPath(userId: string) {
  return `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`;
}

/** Quyền truy cập: chủ sở hữu (tiền tố userId) hoặc admin; chặn đường dẫn lạ. */
export function canAccess(filePath: string, userId: string, isAdmin: boolean) {
  if (!/^[\w-]+\/[\w.-]+\.pdf$/.test(filePath)) return false;
  return isAdmin || filePath.startsWith(`${userId}/`);
}

/** URL tải lên có chữ ký. `size` = kích thước file khai báo (R2 ký kèm để chặn tải lên file lớn hơn). */
export async function createSignedUpload(filePath: string, size: number) {
  if (storageDriver() === "r2") return r2UploadUrl(filePath, size);
  await ensureBucket();
  const res = await fetch(api(`/object/upload/sign/${BUCKET}/${enc(filePath)}`), {
    method: "POST",
    headers: headers(),
    body: "{}",
  });
  if (!res.ok) throw new Error(`Không tạo được liên kết tải lên (${res.status})`);
  const { url } = (await res.json()) as { url: string };
  return api(url.startsWith("/") ? url : `/${url}`);
}

export async function createSignedDownload(filePath: string) {
  if (storageDriver() === "r2") return r2DownloadUrl(filePath);
  const res = await fetch(api(`/object/sign/${BUCKET}/${enc(filePath)}`), {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ expiresIn: 120 }),
  });
  if (!res.ok) return null;
  const { signedURL } = (await res.json()) as { signedURL: string };
  return api(signedURL.startsWith("/") ? signedURL : `/${signedURL}`);
}

export async function removeRemote(filePath: string) {
  if (storageDriver() === "r2") return r2Delete(filePath);
  await fetch(api(`/object/${BUCKET}/${enc(filePath)}`), { method: "DELETE", headers: headers() });
}

// ---- Chế độ cục bộ ----
const ROOT = path.join(process.cwd(), "data", "uploads");
const localFile = (p: string) => path.join(ROOT, ...p.split("/"));

export async function saveLocal(filePath: string, data: Buffer) {
  const f = localFile(filePath);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, data);
}
export const readLocal = (filePath: string) => fs.readFile(localFile(filePath));
export const removeLocal = (filePath: string) => fs.rm(localFile(filePath), { force: true });

/** Đọc nội dung một file PDF đã lưu (mọi kho) — dùng cho sao lưu. Không có file → null. */
export async function readFileBytes(filePath: string): Promise<Buffer | null> {
  if (storageDriver() === "local") {
    try {
      return await readLocal(filePath);
    } catch {
      return null;
    }
  }
  const url = await createSignedDownload(filePath);
  if (!url) return null;
  const res = await fetch(url, { cache: "no-store" });
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
}
