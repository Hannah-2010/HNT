import type { NextRequest } from "next/server";
import { allRows, schoolScope } from "@/lib/admin";
import { logAudit, mutateDb, readDb } from "@/lib/db";
import { lookup } from "@/lib/sjr";
import { adminSensitive, json } from "@/lib/session";

export const maxDuration = 60;

/**
 * Tự xác định Q cho các công bố (bài báo/hội thảo có ISSN hoặc tên tạp chí) dựa trên dữ liệu SJR đã nạp.
 * Mặc định chỉ điền những bài chưa có Q; `force=true` ghi đè các bài xác định tự động (không đụng bài nhập tay).
 */
export async function POST(req: NextRequest) {
  const gate = await adminSensitive();
  if (gate.res) return gate.res;
  const { force } = (await req.json().catch(() => ({}))) as { force?: boolean };

  const db = await readDb(schoolScope(gate.user));
  const cache = new Map<string, Awaited<ReturnType<typeof lookup>>>();
  const updates: { userId: string; pubId: string; q: "Q1" | "Q2" | "Q3" | "Q4"; field: string; year: string }[] = [];
  let scanned = 0;
  let notFound = 0;

  const mine = new Set(allRows(db, gate.user).map((r) => r.row.id));
  for (const [userId, prof] of Object.entries(db.profiles)) {
    if (!mine.has(userId)) continue;
    for (const p of prof.publications) {
      if (p.kind === "book") continue;
      if (p.quartile && !(force && p.quartileSource === "scimago")) continue;
      if (!p.issn && !p.venue) continue;
      scanned++;
      const key = `${p.issn}|${p.venue}|${p.year}`;
      let r = cache.get(key);
      if (!r) {
        r = await lookup({ issn: p.issn, title: p.venue, year: Number(p.year) || undefined });
        cache.set(key, r);
      }
      const j = r.journal;
      if (!j || !j.best) {
        notFound++;
        continue;
      }
      // Lĩnh vực: ưu tiên chuyên ngành có Q cao nhất (người dùng có thể đổi lại cho đúng lĩnh vực của bài)
      const top = [...j.categories].sort((a, b) => a.q.localeCompare(b.q))[0];
      updates.push({ userId, pubId: p.id, q: (top?.q ?? j.best) as "Q1" | "Q2" | "Q3" | "Q4", field: top?.name ?? "", year: String(r.usedYear) });
    }
  }

  if (updates.length) {
    await mutateDb((d) => {
      for (const u of updates) {
        const pub = d.profiles[u.userId]?.publications.find((x) => x.id === u.pubId);
        if (pub) {
          pub.quartile = u.q;
          pub.quartileField = u.field;
          pub.quartileYear = u.year;
          pub.quartileSource = "scimago";
        }
      }
      logAudit(d, gate.user, "sjr:assign", "", `${updates.length}/${scanned} công bố`);
    }, { userIds: [...new Set(updates.map((u) => u.userId))] }); // chỉ đọc/ghi hồ sơ của những người có bài được gán Q
  }
  return json({ scanned, assigned: updates.length, notFound });
}
