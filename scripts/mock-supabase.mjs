// Máy chủ giả lập Supabase (PostgREST + Storage) để kiểm thử adapter mà không cần dự án thật.
// Dùng: node scripts/mock-supabase.mjs [port]
import http from "node:http";

const port = Number(process.argv[2] ?? 54321);
const DELAY = Number(process.env.MOCK_DELAY_MS ?? 0); // giả lập độ trễ mạng (ms) cho mỗi yêu cầu
const KEY = "mock-service-role-key";
const tables = { users: new Map(), profiles: new Map(), notifications: new Map(), audit_logs: new Map(), sjr_journals: new Map(), school_settings: new Map() };
const files = new Map(); // "bucket/path" -> Buffer
let writes = 0;
// Thống kê đọc: số lần gọi và số dòng trả về theo bảng (để đo việc thu hẹp truy vấn). Đặt lại bằng GET /__reset
let reads = {};
const countRead = (table, n) => {
  const r = (reads[table] ??= { calls: 0, rows: 0 });
  r.calls++;
  r.rows += n;
};

const readBody = async (req) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    if (DELAY && !url.pathname.startsWith("/__")) await new Promise((r) => setTimeout(r, DELAY));
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    if (req.method === "OPTIONS") return res.writeHead(204).end();

    if (url.pathname === "/__reset") {
      reads = {};
      return res.end("{}");
    }
    if (url.pathname === "/__stats") {
      res.end(
        JSON.stringify({
          writes,
          reads,
          files: [...files.keys()],
          counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.size])),
        }),
      );
      return;
    }

    // ---------- Storage ----------
    if (url.pathname.startsWith("/storage/v1/")) {
      const p = url.pathname.slice("/storage/v1".length);
      res.setHeader("Content-Type", "application/json");
      if (req.method !== "GET" && req.method !== "PUT" && req.headers.apikey !== KEY) {
        return res.writeHead(401).end(JSON.stringify({ message: "Invalid API key" }));
      }
      if (p === "/bucket" && req.method === "POST") return res.writeHead(200).end(JSON.stringify({ name: "papers" }));
      let m = p.match(/^\/object\/upload\/sign\/([^/]+)\/(.+)$/);
      if (m && req.method === "POST") {
        return res.end(JSON.stringify({ url: `/object/upload/sign/${m[1]}/${m[2]}?token=up-token` }));
      }
      if (m && req.method === "PUT") {
        const body = await readBody(req);
        // multipart: lấy phần giữa sau dòng trống đầu tiên của phần file
        const text = body.toString("latin1");
        const idx = text.indexOf("%PDF");
        const end = text.lastIndexOf("\r\n------");
        files.set(`${m[1]}/${decodeURIComponent(m[2])}`, body.subarray(idx >= 0 ? idx : 0, end > 0 ? end : body.length));
        return res.writeHead(200).end(JSON.stringify({ Key: `${m[1]}/${m[2]}` }));
      }
      m = p.match(/^\/object\/sign\/([^/]+)\/(.+)$/);
      if (m && req.method === "POST") {
        if (!files.has(`${m[1]}/${decodeURIComponent(m[2])}`)) return res.writeHead(404).end(JSON.stringify({ message: "Not found" }));
        return res.end(JSON.stringify({ signedURL: `/object/sign/${m[1]}/${m[2]}?token=dl-token` }));
      }
      if (m && req.method === "GET") {
        const f = files.get(`${m[1]}/${decodeURIComponent(m[2])}`);
        if (!f) return res.writeHead(404).end();
        res.setHeader("Content-Type", "application/pdf");
        return res.end(f);
      }
      // Liệt kê file (dùng cho công cụ chuyển kho): POST /object/list/<bucket> { prefix }
      m = p.match(/^\/object\/list\/([^/]+)$/);
      if (m && req.method === "POST") {
        const { prefix = "" } = JSON.parse((await readBody(req)).toString("utf8") || "{}");
        const root = m[1] + "/" + (prefix ? prefix + "/" : "");
        const seen = new Map();
        for (const [k, f] of files) {
          if (!k.startsWith(root)) continue;
          const [first, ...tail] = k.slice(root.length).split("/");
          if (tail.length) seen.set(first, { name: first, id: null });
          else seen.set(first, { name: first, id: "mock-" + first, metadata: { size: f.length } });
        }
        return res.end(JSON.stringify([...seen.values()]));
      }
      // Tải file bằng khoá dịch vụ: GET /object/authenticated/<bucket>/<path>
      m = p.match(/^\/object\/authenticated\/([^/]+)\/(.+)$/);
      if (m && req.method === "GET") {
        const f = files.get(m[1] + "/" + decodeURIComponent(m[2]));
        if (!f) return res.writeHead(404).end();
        res.setHeader("Content-Type", "application/pdf");
        return res.end(f);
      }
      m = p.match(/^\/object\/([^/]+)\/(.+)$/);
      if (m && req.method === "DELETE") {
        files.delete(`${m[1]}/${decodeURIComponent(m[2])}`);
        return res.end("{}");
      }
      return res.writeHead(404).end("{}");
    }

    // ---------- PostgREST ----------
    if (req.headers.apikey !== KEY) {
      res.writeHead(401).end(JSON.stringify({ message: "Invalid API key" }));
      return;
    }
    const m = url.pathname.match(/^\/rest\/v1\/(\w+)$/);
    const table = m && tables[m[1]];
    if (!table) return res.writeHead(404).end("{}");
    res.setHeader("Content-Type", "application/json");

    if (req.method === "GET") {
      const limit = Number(url.searchParams.get("limit") ?? 1000);
      const offset = Number(url.searchParams.get("offset") ?? 0);
      let rows = [...table.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, data]) => ({ id, data }));
      // Bộ lọc kiểu PostgREST: id=like.2024:* | id=eq.x | id=in.("a","b") | data->>field=eq.x | data->>field=is.null
      for (const [key, f] of url.searchParams) {
        if (["select", "order", "limit", "offset"].includes(key)) continue;
        if (key === "id") {
          if (f.startsWith("like.")) {
            const prefix = f.slice(5).replace(/[*]$/, "");
            rows = rows.filter((r) => r.id.startsWith(prefix));
          } else if (f.startsWith("gt.")) {
            rows = rows.filter((r) => r.id > f.slice(3));
          } else if (f.startsWith("eq.")) {
            rows = rows.filter((r) => r.id === f.slice(3));
          } else if (f.startsWith("in.(")) {
            const set = new Set([...f.slice(4, -1).matchAll(/"([^"]*)"/g)].map((m) => m[1]));
            rows = rows.filter((r) => set.has(r.id));
          } else throw new Error("mock: bộ lọc id chưa hỗ trợ: " + f);
        } else if (key.startsWith("data->>")) {
          const field = key.slice(7);
          if (f.startsWith("eq.")) rows = rows.filter((r) => r.data?.[field] != null && String(r.data[field]) === f.slice(3));
          else if (f === "is.null") rows = rows.filter((r) => r.data?.[field] == null);
          else throw new Error("mock: bộ lọc JSON chưa hỗ trợ: " + f);
        } else throw new Error("mock: tham số chưa hỗ trợ: " + key);
      }
      const ord = url.searchParams.get("order");
      if (ord?.startsWith("data->>")) {
        const [field, dir] = ord.slice(7).split(".");
        rows.sort((a, b) => String(a.data?.[field] ?? "").localeCompare(String(b.data?.[field] ?? "")) * (dir === "desc" ? -1 : 1));
      }
      const total = rows.length;
      if (req.headers.prefer?.includes("count=exact")) res.setHeader("Content-Range", `0-0/${total}`);
      const page = rows.slice(offset, offset + limit);
      countRead(m[1], page.length);
      res.end(JSON.stringify(page));
    } else if (req.method === "DELETE") {
      const f = url.searchParams.get("id") ?? "";
      if (!f.startsWith("in.(")) return res.writeHead(400).end("{}"); // chỉ hỗ trợ xoá theo danh sách id
      const ids = [...f.slice(4, -1).matchAll(/"([^"]*)"/g)].map((x) => x[1]);
      for (const id of ids) table.delete(id);
      res.writeHead(204).end();
    } else if (req.method === "POST") {
      const rows = JSON.parse((await readBody(req)).toString("utf8"));
      for (const r of rows) table.set(r.id, r.data);
      writes += rows.length;
      res.writeHead(201).end();
    } else res.writeHead(405).end();
  })
  .listen(port, () => console.log(`mock supabase on :${port}`));
