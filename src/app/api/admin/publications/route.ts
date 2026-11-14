import type { NextRequest } from "next/server";
import { allRows, csv, fold, schoolScope } from "@/lib/admin";
import { logAudit, mutateDb, readDb } from "@/lib/db";
import { apiUser, json, unauthorized } from "@/lib/session";

const KIND = { journal: "Bài báo", conference: "Hội thảo", book: "Sách/Giáo trình" } as const;

/** Danh sách công bố của trường mình (lọc theo năm, quý, khoa, loại, từ khoá). */
export async function GET(req: NextRequest) {
  const me = await apiUser({ roles: ["admin", "manager"], support: true });
  if (!me) return unauthorized();
  const q = req.nextUrl.searchParams;
  const year = q.get("year") ?? "";
  const quarter = Number(q.get("quarter")) || 0;
  const faculty = q.get("faculty") ?? "";
  const kind = q.get("kind") ?? "";
  const quartile = q.get("quartile") ?? ""; // Q1..Q4 hoặc "none"
  const kw = fold(q.get("q")?.trim() ?? "");

  const db = await readDb(schoolScope(me));
  const out: {
    id: string;
    userId: string;
    author: string;
    faculty: string;
    department: string;
    kind: string;
    title: string;
    authors: string;
    venue: string;
    year: string;
    month: string;
    doi: string;
    url: string;
    verify: string;
    fileId: string;
    quartile: string;
    quartileField: string;
    quartileYear: string;
    email: string;
  }[] = [];

  for (const { row, profile } of allRows(db, me)) {
    if (row.status !== "approved" || row.role === "admin") continue;
    if (faculty && row.faculty !== faculty) continue;
    for (const p of profile?.publications ?? []) {
      if (year && p.year !== year) continue;
      if (kind && p.kind !== kind) continue;
      if (quarter && Math.floor(((Number(p.month) || 1) - 1) / 3) + 1 !== quarter) continue;
      if (quartile === "none" ? p.quartile || p.kind === "book" : quartile && p.quartile !== quartile) continue;
      // Tìm theo tên bài, tác giả, tạp chí, tên/email giảng viên, đơn vị công tác
      const hay = `${p.title} ${p.authors} ${p.venue} ${row.name} ${row.email} ${row.faculty} ${row.department} ${profile?.basic.workUnit ?? ""}`;
      if (kw && !fold(hay).includes(kw)) continue;
      out.push({
        id: p.id,
        userId: row.id,
        author: row.name,
        faculty: row.faculty,
        department: row.department,
        kind: p.kind,
        title: p.title,
        authors: p.authors,
        venue: p.venue,
        year: p.year,
        month: p.month,
        doi: p.doi,
        url: p.url || p.verifyUrl,
        verify: p.verify,
        fileId: p.fileId ?? "",
        quartile: p.quartile ?? "",
        quartileField: p.quartileField ?? "",
        quartileYear: p.quartileYear ?? "",
        email: row.email,
      });
    }
  }
  out.sort((a, b) => `${b.year}${b.month.padStart(2, "0")}`.localeCompare(`${a.year}${a.month.padStart(2, "0")}`));

  if (q.get("format") === "csv") {
    await mutateDb((d) => logAudit(d, me, "export:publications-csv", "", `${out.length} dòng`), { none: true });
    const body = csv([
      ["Giảng viên", "Khoa", "Bộ môn", "Loại", "Tên công trình", "Tác giả", "Tạp chí/Nơi công bố", "Năm", "Tháng", "DOI", "Xác minh", "Hạng Q (SJR)", "Lĩnh vực xếp hạng", "Năm SJR"],
      ...out.map((r) => [
        r.author, r.faculty, r.department, KIND[r.kind as keyof typeof KIND] ?? r.kind, r.title, r.authors, r.venue,
        r.year, r.month, r.doi, r.verify === "verified" ? "Đã xác minh" : "Chưa",
        r.quartile || "", r.quartileField, r.quartileYear,
      ]),
    ]);
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="danh-sach-cong-bo.csv"',
      },
    });
  }
  return json({ total: out.length, items: out.slice(0, 500) });
}
