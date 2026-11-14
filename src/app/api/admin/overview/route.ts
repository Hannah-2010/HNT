import type { NextRequest } from "next/server";
import { allRows, schoolScope } from "@/lib/admin";
import { readDb } from "@/lib/db";
import { apiUser, json, unauthorized } from "@/lib/session";

/** Số liệu tổng quan cho biểu đồ của admin: theo năm, theo quý của một năm, theo khoa/bộ môn. */
export async function GET(req: NextRequest) {
  const me = await apiUser({ roles: ["admin", "manager"], support: true });
  if (!me) return unauthorized();
  const q = req.nextUrl.searchParams;
  const now = new Date().getFullYear();
  const year = String(Number(q.get("year")) || now);
  const group = q.get("group") === "department" ? "department" : "faculty";

  const db = await readDb(schoolScope(me));
  const rows = allRows(db, me);
  const lecturers = rows.filter((r) => r.row.role !== "admin" && r.row.status === "approved");
  const locked = rows.filter((r) => r.row.status === "locked").length;

  const years = Array.from({ length: 6 }, (_, i) => String(now - 5 + i));
  const byYear = years.map((y) => ({ label: y, value: 0 }));
  const byQuarter = ["Q1", "Q2", "Q3", "Q4"].map((label) => ({ label, value: 0 }));
  const byMonth = Array.from({ length: 12 }, (_, i) => ({ label: `T${i + 1}`, value: 0 }));
  const groups = new Map<string, { label: string; value: number; lecturers: number; q1: number }>();
  // Thống kê theo hạng Q (SCImago SJR) của các công bố trong năm đã chọn; "Chưa xác định" gồm bài báo/hội thảo chưa có Q
  const byQuartile = ["Q1", "Q2", "Q3", "Q4", "Chưa xác định"].map((label) => ({ label, value: 0 }));
  let publications = 0;
  let verified = 0;
  let projects = 0;

  for (const { row, profile } of lecturers) {
    projects += profile?.projects.length ?? 0;
    const key = (group === "faculty" ? row.faculty : [row.faculty, row.department].filter(Boolean).join(" / ")) || "Chưa cập nhật";
    const g = groups.get(key) ?? { label: key, value: 0, lecturers: 0, q1: 0 };
    g.lecturers++;
    for (const p of profile?.publications ?? []) {
      publications++;
      if (p.verify === "verified") verified++;
      const yi = years.indexOf(p.year);
      if (yi >= 0) byYear[yi].value++;
      if (p.year === year) {
        const m = Math.min(12, Math.max(1, Number(p.month) || 1));
        byMonth[m - 1].value++;
        byQuarter[Math.floor((m - 1) / 3)].value++;
        g.value++;
        if (p.kind !== "book") {
          const qi = p.quartile ? ["Q1", "Q2", "Q3", "Q4"].indexOf(p.quartile) : 4;
          byQuartile[qi < 0 ? 4 : qi].value++;
          if (p.quartile === "Q1") g.q1++;
        }
      }
    }
    groups.set(key, g);
  }

  return json({
    year,
    totals: { lecturers: lecturers.length, locked, publications, verified, projects },
    byYear,
    byQuarter,
    byMonth,
    byQuartile,
    byGroup: [...groups.values()].sort((a, b) => b.value - a.value).slice(0, 12),
  });
}
