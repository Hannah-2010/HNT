import type { NextRequest } from "next/server";
import { extractIssns, normIssn } from "@/lib/sjr-parse";
import { lookup } from "@/lib/sjr";
import { json, lightAuth, unauthorized } from "@/lib/session";

/**
 * Tra Q (SCImago SJR) theo ISSN hoặc tên tạp chí.
 * Tốc độ: kiểm tra phiên (nhớ 30 giây) và tra cứu chạy SONG SONG; nếu không được phép thì bỏ kết quả.
 */
export async function GET(req: NextRequest) {
  const auth = await lightAuth();
  if (!auth) return unauthorized();
  const q = req.nextUrl.searchParams;
  const issn = (q.get("issn") ?? "").trim().slice(0, 100);
  const title = (q.get("title") ?? "").trim().slice(0, 300);
  const year = Number(q.get("year")) || undefined;
  if (!issn && !title) return json({ error: "Cần ISSN hoặc tên tạp chí" }, 400);

  const work = lookup({ issn, title, year });
  work.catch(() => {}); // nếu bị từ chối thì không để lỗi của lần tra bỏ đi làm sập tiến trình
  if (!(await auth.check())) return unauthorized();
  let r: Awaited<typeof work>;
  try {
    r = await work;
  } catch {
    return json({ error: "Dịch vụ tra cứu Q tạm thời gián đoạn. Bạn vẫn có thể mở SCImago để tra và chọn Q thủ công, hoặc thử lại sau ít phút." }, 503);
  }

  const first = extractIssns(issn)[0] ?? normIssn(issn);
  const scimagoUrl = first
    ? `https://www.scimagojr.com/journalsearch.php?q=${encodeURIComponent(first)}&tip=iss`
    : `https://www.scimagojr.com/journalsearch.php?q=${encodeURIComponent(title)}&tip=jou`;
  const res = json({
    loadedYears: r.years,
    found: !!r.journal,
    usedYear: r.usedYear,
    journal: r.journal,
    matchedBy: r.matchedBy,
    issnValid: r.issnValid,
    scimagoUrl: scimagoUrl,
  });
  // Kết quả tìm thấy cho phép trình duyệt nhớ 2 phút (tra lại cùng tạp chí là tức thì); không tìm thấy thì không nhớ
  res.headers.set("Cache-Control", r.journal ? "private, max-age=120" : "no-store");
  return res;
}
