import "server-only";
import { presignUrl } from "./sigv4";

/**
 * Cloudflare R2 (tương thích S3) làm kho lưu file PDF. Bật khi đặt đủ 4 biến môi trường:
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
 * (tuỳ chọn R2_ENDPOINT để trỏ tới máy chủ giả lập khi kiểm thử).
 * Bucket để RIÊNG TƯ; file chỉ truy cập qua URL có chữ ký ngắn hạn do máy chủ cấp sau khi kiểm tra quyền.
 */
const cfg = () => ({
  account: process.env.R2_ACCOUNT_ID ?? "",
  accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  bucket: process.env.R2_BUCKET ?? "",
  endpoint: process.env.R2_ENDPOINT ?? "",
});

export const r2Configured = () => {
  const c = cfg();
  return Boolean(c.account && c.accessKeyId && c.secretAccessKey && c.bucket);
};

function base() {
  const c = cfg();
  if (c.endpoint) {
    const u = new URL(c.endpoint);
    return { host: u.host, protocol: u.protocol.replace(":", "") as "https" | "http" };
  }
  return { host: `${c.account}.r2.cloudflarestorage.com`, protocol: "https" as const };
}

function sign(method: "GET" | "PUT" | "DELETE", key: string, opts: { expires: number; query?: Record<string, string>; signedHeaders?: Record<string, string> }) {
  const c = cfg();
  const b = base();
  return presignUrl({
    method,
    host: b.host,
    protocol: b.protocol,
    path: `/${c.bucket}/${key}`,
    region: "auto", // R2 luôn dùng vùng "auto"
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secretAccessKey,
    ...opts,
  });
}

/**
 * URL để trình duyệt TẢI LÊN file (PUT). Ký kèm kích thước và loại file đã khai báo: R2 từ chối nếu thân yêu cầu
 * khác khai báo, nên không thể tải lên file lớn hơn mức đã được máy chủ kiểm tra.
 */
export const r2UploadUrl = (key: string, size: number, type = "application/pdf") =>
  sign("PUT", key, { expires: 900, signedHeaders: { "content-type": type, "content-length": String(size) } });

/** Máy chủ ghi một đối tượng nhỏ (vd. tệp chỉ mục SJR) lên R2. */
export async function r2Put(key: string, body: string, type = "application/json") {
  const buf = Buffer.from(body, "utf8");
  const res = await fetch(r2UploadUrl(key, buf.length, type), { method: "PUT", headers: { "Content-Type": type }, body: buf });
  if (!res.ok) throw new Error(`Không ghi được lên R2 (${res.status})`);
}

/** Máy chủ đọc một đối tượng nhỏ từ R2; không có → null. */
export async function r2Get(key: string): Promise<string | null> {
  const res = await fetch(sign("GET", key, { expires: 60 }), { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Không đọc được từ R2 (${res.status})`);
  return res.text();
}

/** URL để XEM/TẢI file (GET), sống 2 phút, hiển thị trực tiếp trong trình duyệt. */
export const r2DownloadUrl = (key: string) =>
  sign("GET", key, { expires: 120, query: { "response-content-type": "application/pdf", "response-content-disposition": "inline" } });

/** Xoá file khỏi R2 (máy chủ gọi trực tiếp bằng URL ký sẵn). */
export async function r2Delete(key: string) {
  const res = await fetch(sign("DELETE", key, { expires: 60 }), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`Không xoá được file trên R2 (${res.status})`);
}
