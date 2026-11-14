import type { NextRequest } from "next/server";
import { canManageUsers, canView, maskProfile, seesSensitive } from "@/lib/access";
import { logAudit, mutateDb, readDb } from "@/lib/db";
import { buildCvDocx } from "@/lib/export-docx";
import { buildCvPdf } from "@/lib/export-pdf";
import { emptyProfile } from "@/lib/rules";
import { effectiveSchool } from "@/lib/school-config";
import { agencyOfInstitution } from "@/lib/universities";
import { apiUser, json, unauthorized } from "@/lib/session";

/**
 * Xuất LLKH. ?format=pdf (mặc định cho trình duyệt) hoặc docx.
 * Admin có thể truyền ?userId=... để tải hồ sơ của giảng viên bất kỳ (được ghi nhật ký).
 */
export async function GET(req: NextRequest) {
  const me = await apiUser();
  if (!me) return unauthorized();
  const q = req.nextUrl.searchParams;
  const targetId = q.get("userId") || me.id;
  if (targetId !== me.id && !canManageUsers(me)) return unauthorized();
  const format = q.get("format") === "docx" ? "docx" : "pdf";

  const db = await readDb({ userId: targetId });
  const target = db.users.find((u) => u.id === targetId);
  if (!target || !canView(me, { user: target, profile: db.profiles[target.id] })) return json({ error: "Không tìm thấy hồ sơ" }, 404);
  if (targetId !== me.id) await mutateDb((d) => logAudit(d, me, `export:cv-${format}`, target.email, "", target.schoolId), { none: true });
  const full = db.profiles[targetId] ?? emptyProfile(target.name, target.email);
  // Quản lý đơn vị xuất hồ sơ của người khác: bỏ thông tin cá nhân nhạy cảm.
  const profile = seesSensitive(me, target.id) ? full : maskProfile(full);

  const opt = { books: q.get("books") === "1", awards: q.get("awards") === "1", // Cơ quan chủ quản: tự nhận theo tên nơi công tác (danh bạ trường cả nước); không nhận ra thì theo trường đang dùng hệ thống.
    ministry: agencyOfInstitution(profile.basic.workUnit) ?? effectiveSchool(db, target.schoolId).ministry,
  };
  const safe = (profile.basic.fullName || "giang-vien")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9]+/g, "-");
  const inline = q.get("inline") === "1";

  if (format === "docx") {
    const buf = await buildCvDocx(profile, opt);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="LLKH-${safe}.docx"`,
      },
    });
  }
  const pdf = await buildCvPdf(profile, opt);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="LLKH-${safe}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
