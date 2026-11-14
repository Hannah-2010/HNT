// Máy chủ giả lập Cloudflare R2 (S3, URL ký sẵn kiểu path-style) để kiểm thử mà không cần tài khoản thật.
// Kiểm tra chữ ký AWS SigV4 giống S3/R2 thật: sai chữ ký, hết hạn, sai kích thước/loại file đã ký đều bị từ chối (403).
// Dùng: node scripts/mock-r2.mjs [port=54330]   — bucket mặc định "papers-test", khoá mẫu bên dưới.
import http from "node:http";
import { createHash, createHmac } from "node:crypto";

export const MOCK = { bucket: "papers-test", accessKeyId: "MOCKKEY123", secretAccessKey: "mock-secret/key+value", region: "auto" };
const port = Number(process.argv[2] ?? 54330);
const DELAY = Number(process.env.MOCK_DELAY_MS ?? 0);
let gets = 0; // số lần đọc (GET) đã phục vụ, để kiểm tra việc gộp các yêu cầu đọc trùng
const objects = new Map(); // key -> { body: Buffer, type: string }

const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const hmac = (k, d) => createHmac("sha256", k).update(d).digest();

/** Trả về null nếu chữ ký hợp lệ, ngược lại là lý do từ chối. */
function verify(req, url) {
  const q = url.searchParams;
  if (q.get("X-Amz-Algorithm") !== "AWS4-HMAC-SHA256") return "thiếu X-Amz-Algorithm";
  const [akid, date, region, service, term] = (q.get("X-Amz-Credential") ?? "").split("/");
  if (akid !== MOCK.accessKeyId || region !== MOCK.region || service !== "s3" || term !== "aws4_request") return "credential sai";
  const amz = q.get("X-Amz-Date") ?? "";
  const t = Date.UTC(+amz.slice(0, 4), +amz.slice(4, 6) - 1, +amz.slice(6, 8), +amz.slice(9, 11), +amz.slice(11, 13), +amz.slice(13, 15));
  if (Date.now() > t + Number(q.get("X-Amz-Expires") ?? 0) * 1000) return "URL đã hết hạn";
  if (Date.now() < t - 5 * 60 * 1000) return "thời gian ký ở tương lai";
  const names = (q.get("X-Amz-SignedHeaders") ?? "").split(";");
  const canonicalHeaders = names.map((n) => `${n}:${String(req.headers[n] ?? "").trim()}\n`).join("");
  const params = [...q.entries()].filter(([k]) => k !== "X-Amz-Signature").sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const canonicalQuery = params.map(([k, v]) => `${enc(k)}=${enc(v)}`).join("&");
  const canonicalUri = url.pathname.split("/").map((s) => enc(decodeURIComponent(s))).join("/");
  const canonical = [req.method, canonicalUri, canonicalQuery, canonicalHeaders, names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const sts = ["AWS4-HMAC-SHA256", amz, `${date}/${region}/s3/aws4_request`, createHash("sha256").update(canonical).digest("hex")].join("\n");
  const key = hmac(hmac(hmac(hmac("AWS4" + MOCK.secretAccessKey, date), region), "s3"), "aws4_request");
  return createHmac("sha256", key).update(sts).digest("hex") === q.get("X-Amz-Signature") ? null : "SignatureDoesNotMatch";
}

const cors = (res) => {
  // Giống cấu hình CORS của bucket R2 thật: cho phép PUT/GET/DELETE từ trình duyệt
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "PUT, GET, DELETE, HEAD");
  res.setHeader("Access-Control-Allow-Headers", "content-type, content-length");
  res.setHeader("Access-Control-Expose-Headers", "ETag");
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    if (DELAY && !req.url.startsWith("/__")) await new Promise((r) => setTimeout(r, DELAY)); // giả lập độ trễ mạng
    cors(res);
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    if (url.pathname === "/__files") {
      return res.end(JSON.stringify({ gets, keys: [...objects.keys()], bytes: [...objects.values()].reduce((a, o) => a + o.body.length, 0) }));
    }
    const prefix = `/${MOCK.bucket}/`;
    if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end("NoSuchBucket");
    const key = decodeURIComponent(url.pathname.slice(prefix.length));
    const bad = verify(req, url);
    if (bad) return res.writeHead(403, { "Content-Type": "text/plain" }).end(`AccessDenied: ${bad}`);

    if (req.method === "PUT") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks);
      objects.set(key, { body, type: String(req.headers["content-type"] ?? "") });
      return res.writeHead(200, { ETag: '"mock-etag"' }).end();
    }
    if (req.method === "GET") gets++;
    const obj = objects.get(key);
    if (req.method === "DELETE") {
      objects.delete(key);
      return res.writeHead(204).end();
    }
    if (!obj) return res.writeHead(404).end("NoSuchKey");
    if (req.method === "HEAD" || req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": url.searchParams.get("response-content-type") ?? obj.type,
        "Content-Disposition": url.searchParams.get("response-content-disposition") ?? "attachment",
        "Content-Length": obj.body.length,
      });
      return res.end(req.method === "HEAD" ? undefined : obj.body);
    }
    res.writeHead(405).end();
  })
  .listen(port, () => console.log(`mock R2 on :${port}`));
