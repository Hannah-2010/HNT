// Máy chủ giả lập Google OAuth token + Drive v3 (thư mục, liệt kê, tải lên multipart, xoá) để kiểm thử sao lưu mà không cần tài khoản thật.
// Dùng: node scripts/mock-drive.mjs [port=54340]. Đặt GOOGLE_TOKEN_URL=http://localhost:54340/token, GOOGLE_DRIVE_API=http://localhost:54340/drive/v3,
// GOOGLE_DRIVE_UPLOAD=http://localhost:54340/upload/drive/v3 cho app. Kiểm tra: mọi yêu cầu Drive phải có "Authorization: Bearer mock-access".
// Điều khiển: POST /__fail?n=2 (cho 2 yêu cầu upload kế tiếp trả 500), POST /__revoke (token endpoint trả 400), GET /__state (xem toàn bộ).
import http from "node:http";

const port = Number(process.argv[2] ?? 54340);
const files = new Map(); // id → { id, name, parents, mime, body: Buffer }
let seq = 0;
let failUploads = 0;
let revoked = false;
let tokenCalls = 0;
const FOLDER = "application/vnd.google-apps.folder";

const readBody = async (req) => {
  const c = [];
  for await (const x of req) c.push(x);
  return Buffer.concat(c);
};
const send = (res, code, obj) => res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(obj));

/** Hiểu đúng các mẫu truy vấn q mà ứng dụng dùng. */
function matches(f, q) {
  if (f.trashed) return false;
  const conds = q.split(" and ").map((s) => s.trim());
  return conds.every((c) => {
    let m;
    if ((m = c.match(/^name = '(.*)'$/))) return f.name === m[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
    if ((m = c.match(/^name contains '(.*)'$/))) return f.name.includes(m[1]);
    if ((m = c.match(/^mimeType = '(.*)'$/))) return f.mime === m[1];
    if ((m = c.match(/^'(.*)' in parents$/))) return f.parents.includes(m[1]);
    if (c === "trashed = false") return !f.trashed;
    return false;
  });
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    if (url.pathname === "/__state") {
      return send(res, 200, { tokenCalls, files: [...files.values()].map((f) => ({ id: f.id, name: f.name, parents: f.parents, mime: f.mime, size: f.body?.length ?? 0 })) });
    }
    if (url.pathname === "/__file") return res.writeHead(200).end(files.get(url.searchParams.get("id"))?.body ?? Buffer.alloc(0));
    if (url.pathname === "/__fail") {
      failUploads = Number(url.searchParams.get("n") ?? 1);
      return send(res, 200, { failUploads });
    }
    if (url.pathname === "/__revoke") {
      revoked = url.searchParams.get("off") !== "1";
      return send(res, 200, { revoked });
    }
    if (url.pathname === "/token") {
      const p = new URLSearchParams((await readBody(req)).toString());
      tokenCalls++;
      if (revoked || p.get("grant_type") !== "refresh_token" || p.get("client_id") !== "mock-client" || p.get("client_secret") !== "mock-secret" || p.get("refresh_token") !== "mock-refresh") {
        return send(res, 400, { error: "invalid_grant" });
      }
      return send(res, 200, { access_token: "mock-access", expires_in: 3600, token_type: "Bearer" });
    }
    // Khi "thu hồi", mọi khoá cũ cũng bị từ chối (giống Google thật): app phải lấy khoá mới rồi mới gặp lỗi invalid_grant ở /token
    if (revoked || req.headers.authorization !== "Bearer mock-access") return send(res, 401, { error: { message: "unauthorized" } });

    // Tải lên multipart
    if (req.method === "POST" && url.pathname === "/upload/drive/v3/files") {
      if (failUploads > 0) {
        failUploads--;
        await readBody(req);
        return send(res, 500, { error: { message: "backend error" } });
      }
      const raw = await readBody(req);
      const boundary = /boundary=(.+)$/.exec(req.headers["content-type"] ?? "")?.[1];
      const parts = raw.toString("latin1").split(`--${boundary}`);
      const metaStart = parts[1].indexOf("\r\n\r\n") + 4;
      const meta = JSON.parse(Buffer.from(parts[1].slice(metaStart).replace(/\r\n$/, ""), "latin1").toString("utf8"));
      // Nội dung nhị phân: cắt theo byte trong buffer gốc (không qua chuỗi) để giữ nguyên PDF
      const marker = Buffer.from(`--${boundary}`);
      const first = raw.indexOf(marker);
      const second = raw.indexOf(marker, first + marker.length);
      const third = raw.indexOf(marker, second + marker.length);
      const partBuf = raw.subarray(second + marker.length, third);
      const headEnd = partBuf.indexOf("\r\n\r\n") + 4;
      const mime = /Content-Type: (.+)\r\n/.exec(partBuf.subarray(0, headEnd).toString("latin1"))?.[1] ?? "application/octet-stream";
      const body = partBuf.subarray(headEnd, partBuf.length - 2); // bỏ "\r\n" cuối
      const id = `f${++seq}`;
      files.set(id, { id, name: meta.name, parents: meta.parents ?? ["root"], mime, body });
      return send(res, 200, { id });
    }
    // Tạo thư mục
    if (req.method === "POST" && url.pathname === "/drive/v3/files") {
      const meta = JSON.parse((await readBody(req)).toString("utf8"));
      const id = `d${++seq}`;
      files.set(id, { id, name: meta.name, parents: meta.parents ?? ["root"], mime: meta.mimeType ?? FOLDER, body: null });
      return send(res, 200, { id });
    }
    // Liệt kê
    if (req.method === "GET" && url.pathname === "/drive/v3/files") {
      const q = url.searchParams.get("q") ?? "";
      const size = Number(url.searchParams.get("pageSize") ?? 100);
      const start = Number(url.searchParams.get("pageToken") ?? 0);
      const all = [...files.values()].filter((f) => matches(f, q));
      const page = all.slice(start, start + size);
      return send(res, 200, { files: page.map((f) => ({ id: f.id, name: f.name, size: f.body ? String(f.body.length) : undefined })), ...(start + size < all.length ? { nextPageToken: String(start + size) } : {}) });
    }
    // Xoá
    const del = /^\/drive\/v3\/files\/(.+)$/.exec(url.pathname);
    if (req.method === "DELETE" && del) {
      const ok = files.delete(decodeURIComponent(del[1]));
      return res.writeHead(ok ? 204 : 404).end();
    }
    res.writeHead(404).end();
  })
  .listen(port, () => console.log(`mock Drive on :${port}`));
