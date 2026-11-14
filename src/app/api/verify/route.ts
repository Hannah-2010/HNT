import type { NextRequest } from "next/server";
import { apiUser, json, unauthorized } from "@/lib/session";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

function similarity(a: string, b: string) {
  const A = new Set(norm(a));
  const B = new Set(norm(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((w) => B.has(w) && inter++);
  return inter / Math.max(A.size, B.size);
}

interface CrossrefItem {
  title?: string[];
  DOI?: string;
  URL?: string;
  author?: { given?: string; family?: string }[];
  "container-title"?: string[];
  ISSN?: string[];
  issued?: { "date-parts"?: number[][] };
}

/** Kiểm tra bài báo có thật bằng Crossref (theo DOI hoặc tên bài báo). */
export async function GET(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const title = req.nextUrl.searchParams.get("title")?.trim() ?? "";
  const doi = req.nextUrl.searchParams.get("doi")?.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "") ?? "";
  if (!title && !doi) return json({ error: "Thiếu tên bài báo hoặc DOI" }, 400);

  const headers = { "User-Agent": "HCMUTE-ScientificCV/1.0 (mailto:admin@hcmute.edu.vn)" };
  try {
    let item: CrossrefItem | undefined;
    if (doi) {
      const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers });
      if (r.ok) item = ((await r.json()) as { message: CrossrefItem }).message;
    } else {
      const r = await fetch(
        `https://api.crossref.org/works?rows=3&query.bibliographic=${encodeURIComponent(title)}`,
        { headers },
      );
      if (r.ok) {
        const items = ((await r.json()) as { message: { items: CrossrefItem[] } }).message.items;
        item = items.find((i) => similarity(title, i.title?.[0] ?? "") >= 0.8);
      }
    }
    if (!item) return json({ verify: "not_found" });
    return json({
      verify: "verified",
      url: item.URL ?? (item.DOI ? `https://doi.org/${item.DOI}` : ""),
      found: {
        title: item.title?.[0] ?? "",
        doi: item.DOI ?? "",
        venue: item["container-title"]?.[0] ?? "",
        issn: item.ISSN?.[0] ?? "",
        year: String(item.issued?.["date-parts"]?.[0]?.[0] ?? ""),
        authors: (item.author ?? []).map((a) => `${a.given ?? ""} ${a.family ?? ""}`.trim()).join(", "),
      },
    });
  } catch {
    return json({ error: "Không kết nối được dịch vụ kiểm tra (Crossref)" }, 502);
  }
}
