import { aiEnabled, claude, extractJson } from "@/lib/ai";
import { allRows, fold, schoolScope } from "@/lib/admin";
import { addNotification, logAudit, mutateDb, readDb } from "@/lib/db";
import { adminSensitive, json } from "@/lib/session";

interface Cand {
  id: string;
  name: string;
  faculty: string;
  dirs: string[];
}
interface Pair {
  a: string;
  b: string;
  score: number;
  reason: string;
}

const tokens = (c: Cand) =>
  new Set(
    c.dirs
      .flatMap((d) => fold(d).split(/[^a-z0-9]+/))
      .filter((w) => w.length > 2),
  );

function keywordPairs(list: Cand[]): Pair[] {
  const out: Pair[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const A = tokens(list[i]);
      const B = tokens(list[j]);
      const common = [...A].filter((w) => B.has(w));
      if (!common.length) continue;
      const score = common.length / new Set([...A, ...B]).size;
      out.push({ a: list[i].id, b: list[j].id, score, reason: `Từ khoá chung: ${common.join(", ")}` });
    }
  }
  return out.filter((p) => p.score >= 0.15).sort((x, y) => y.score - x.score);
}

async function aiPairs(list: Cand[]): Promise<Pair[]> {
  const out = await claude({
    system:
      'Bạn ghép cặp giảng viên có hướng nghiên cứu gần nhau để hợp tác. Trả về DUY NHẤT JSON: {"pairs":[{"a":"id","b":"id","score":0-1,"reason":"1 câu tiếng Việt"}]}. Chỉ lấy cặp score >= 0.5, tối đa 15 cặp.',
    messages: [{ role: "user", content: JSON.stringify(list.map((c) => ({ id: c.id, directions: c.dirs }))) }],
    maxTokens: 2000,
  });
  const ids = new Set(list.map((c) => c.id));
  return extractJson<{ pairs: Pair[] }>(out).pairs.filter((p) => ids.has(p.a) && ids.has(p.b) && p.a !== p.b);
}

/** Ghép hướng nghiên cứu giữa các giảng viên có nhu cầu nghiên cứu và gửi thông báo cho cả hai. */
export async function POST() {
  const gate = await adminSensitive();
  if (gate.res) return gate.res;
  const admin = gate.user;
  const db = await readDb(schoolScope(admin));
  const cands: Cand[] = allRows(db, admin)
    .filter(({ row, profile }) => row.status === "approved" && profile?.extra.research && row.directions.length)
    .map(({ row }) => ({ id: row.id, name: row.name, faculty: row.faculty, dirs: row.directions }));

  let pairs: Pair[] = [];
  let engine: "ai" | "keyword" = "keyword";
  if (cands.length >= 2) {
    if (aiEnabled()) {
      try {
        pairs = await aiPairs(cands);
        engine = "ai";
      } catch {
        pairs = keywordPairs(cands);
      }
    } else pairs = keywordPairs(cands);
  }

  const byId = new Map(cands.map((c) => [c.id, c]));
  let sent = 0;
  // Mỗi cặp (người nhận, người được gợi ý) chỉ có một thông báo: id cố định để chống gửi trùng khi chạy lại
  const nid = (to: string, other: string) => `match-${to}-${other}`;
  const notifyIds = pairs.flatMap((p) => [nid(p.a, p.b), nid(p.b, p.a)]);
  await mutateDb((d) => {
    logAudit(d, admin, "match:research", "", `${cands.length} ứng viên, ${pairs.length} cặp`);
    for (const p of pairs) {
      const A = byId.get(p.a)!;
      const B = byId.get(p.b)!;
      for (const [to, other] of [[A, B], [B, A]] as const) {
        const title = `Gợi ý hợp tác nghiên cứu: ${other.name}`;
        if (d.notifications.some((n) => n.id === nid(to.id, other.id))) continue;
        addNotification(
          d,
          to.id,
          title,
          `${other.name} (${other.faculty || "chưa rõ khoa"}) có hướng nghiên cứu gần với bạn: ${other.dirs.join(", ")}. ${p.reason}`,
          nid(to.id, other.id),
        );
        sent++;
      }
    }
  }, { none: true, notificationIds: notifyIds });

  return json({
    engine,
    candidates: cands.length,
    pairs: pairs.map((p) => ({ ...p, aName: byId.get(p.a)?.name, bName: byId.get(p.b)?.name })),
    notificationsSent: sent,
  });
}
