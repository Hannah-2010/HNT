import { createHash, createHmac } from "node:crypto";

/**
 * Tạo URL có chữ ký sẵn (presigned URL) theo AWS Signature V4 — dùng cho Cloudflare R2 (tương thích S3), không cần thư viện ngoài.
 * Trình duyệt dùng URL này để tải file lên/xuống TRỰC TIẾP với R2 mà không cần khoá bí mật và không qua máy chủ web.
 *
 * Kiểm chứng bằng ví dụ chính thức của AWS (xem scripts/test-sigv4.mjs).
 */
export interface PresignInput {
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  /** Tên máy chủ, vd. "<account>.r2.cloudflarestorage.com". */
  host: string;
  /** Đường dẫn gốc "/bucket/key" (chưa mã hoá). */
  path: string;
  region: string;
  service?: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Thời hạn URL, giây (1–604800). */
  expires: number;
  /** Tham số truy vấn thêm sẽ được ký (vd. response-content-disposition). */
  query?: Record<string, string>;
  /** Header bắt buộc khi gọi URL và đã được ký, vd. content-type, content-length (khoá viết thường). */
  signedHeaders?: Record<string, string>;
  /** Giao thức (mặc định https); chỉ đổi khi kiểm thử với máy chủ giả lập. */
  protocol?: "https" | "http";
  /** Thời điểm ký (mặc định bây giờ); chỉ đổi khi kiểm thử. */
  now?: Date;
}

/** Mã hoá URI theo RFC 3986 (AWS yêu cầu mã hoá cả !'()*). */
const uriEncode = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data, "utf8").digest();
const sha256Hex = (data: string) => createHash("sha256").update(data, "utf8").digest("hex");

export function presignUrl(i: PresignInput): string {
  const service = i.service ?? "s3";
  const now = i.now ?? new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); // 20130524T000000Z
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${i.region}/${service}/aws4_request`;

  // Header đã ký: luôn có host; cộng thêm header do người gọi yêu cầu. Sắp xếp theo tên.
  const headers: Record<string, string> = { host: i.host, ...(i.signedHeaders ?? {}) };
  const names = Object.keys(headers).sort();
  const signedHeaders = names.join(";");
  const canonicalHeaders = names.map((n) => `${n}:${headers[n].trim().replace(/\s+/g, " ")}\n`).join("");

  const query: Record<string, string> = {
    ...(i.query ?? {}),
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${i.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(i.expires),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${uriEncode(k)}=${uriEncode(query[k])}`)
    .join("&");
  const canonicalUri = i.path.split("/").map(uriEncode).join("/");

  const canonicalRequest = [i.method, canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${i.secretAccessKey}`, dateStamp), i.region), service), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  return `${i.protocol ?? "https"}://${i.host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
