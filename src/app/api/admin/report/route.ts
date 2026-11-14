import type { NextRequest } from "next/server";
import { allRows, csv, schoolScope } from "@/lib/admin";
import { readDb } from "@/lib/db";
import { apiUser, json, unauthorized } from "@/lib/session";

/**
 * Báo cáo NCKH & công bố theo Khoa/Bộ môn, theo tháng/quý/năm.
 * `min` = số công bố tối thiểu của mỗi giảng viên trong năm để tính "đạt".
 */
export async function GET(req: NextRequest) {
  const me = await apiUser({ roles: ["admin", "manager"], support: true });
  if (!me) return unauthorized();
  const q = req.nextUrl.searchParams;
  const group = q.get("group") === "department" ? "department" : "faculty";
  const period = (["month", "quarter", "year"].includes(q.get("period") ?? "") ? q.get("period") : "quarter") as
    | "month"
    | "quarter"
    | "year";
  const year = String(Number(q.get("year")) || new Date().getFullYear());
  const min = Math.max(0, Number(q.get("min")) || 0);

  const slots = period === "month" ? 12 : period === "quarter" ? 4 : 1;
  const slotOf = (m: number) => (period === "month" ? m - 1 : period === "quarter" ? Math.floor((m - 1) / 3) : 0);
  const labels = Array.from({ length: slots }, (_, i) =>
    period === "month" ? `T${i + 1}` : period === "quarter" ? `Q${i + 1}` : year,
  );

  const db = await readDb(schoolScope(me));
  const groups = new Map<
    string,
    { name: string; lecturers: number; total: number; byPeriod: number[]; projects: number; passed: number; failed: number; q: number[] }
  >();

  for (const { row, profile } of allRows(db, me)) {
    if (row.status !== "approved" || row.role === "admin") continue;
    const key = (group === "faculty" ? row.faculty : `${row.faculty} / ${row.department}`) || "Chưa cập nhật";
    const g =
      groups.get(key) ??
      { name: key, lecturers: 0, total: 0, byPeriod: Array(slots).fill(0), projects: 0, passed: 0, failed: 0, q: [0, 0, 0, 0] };
    g.lecturers++;
    let inYear = 0;
    for (const p of profile?.publications ?? []) {
      if (p.year !== year) continue;
      inYear++;
      g.byPeriod[slotOf(Number(p.month) || 1)]++;
      const qi = p.quartile ? ["Q1", "Q2", "Q3", "Q4"].indexOf(p.quartile) : -1;
      if (qi >= 0) g.q[qi]++;
    }
    g.total += inYear;
    g.projects += profile?.projects.length ?? 0;
    if (min > 0) {
      if (inYear >= min) g.passed++;
      else g.failed++;
    }
    groups.set(key, g);
  }

  const rows = [...groups.values()].sort((a, b) => b.total - a.total);
  if (q.get("format") === "csv") {
    const body = csv([
      [group === "faculty" ? "Khoa" : "Khoa / Bộ môn", "Số giảng viên", `Tổng công bố ${year}`, ...labels, "Số đề tài", "Q1", "Q2", "Q3", "Q4", ...(min ? [`Đạt (≥${min})`, "Không đạt"] : [])],
      ...rows.map((r) => [r.name, r.lecturers, r.total, ...r.byPeriod, r.projects, ...r.q, ...(min ? [r.passed, r.failed] : [])]),
    ]);
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bao-cao-nckh-${year}.csv"`,
      },
    });
  }
  return json({ year, labels, min, rows });
}
