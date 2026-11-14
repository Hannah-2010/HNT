import type { NextRequest } from "next/server";
import { aiEnabled, claude, type ChatMsg } from "@/lib/ai";
import { readDb } from "@/lib/db";
import { emptyProfile, highestQualification, validateProfile } from "@/lib/rules";
import { apiUser, isAdminUser, json, schoolOf, unauthorized } from "@/lib/session";
import { matchKb, systemPrompt, topicMenu } from "@/lib/support-kb";

/** Tóm tắt tình trạng hồ sơ để trợ lý hướng dẫn đúng ngữ cảnh (không chứa dữ liệu nhạy cảm như CCCD/SĐT). */
async function userContext(userId: string, name: string, admin: boolean) {
  const db = await readDb({ userId });
  const p = db.profiles[userId] ?? emptyProfile(name, "");
  const hi = highestQualification(p);
  const errors = validateProfile(p);
  const missing: string[] = [];
  if (!p.basic.faculty) missing.push("khoa");
  if (!p.basic.birthDate) missing.push("ngày sinh");
  if (!p.basic.phoneMobile) missing.push("số di động");
  if (!p.degrees.length) missing.push("quá trình đào tạo");
  if (!p.work.length) missing.push("quá trình công tác");
  if (!p.publications.length) missing.push("công bố khoa học");
  return [
    `- Vai trò: ${admin ? "quản trị viên" : "giảng viên"}`,
    `- Học vị/chức danh cao nhất: ${hi.label}${hi.since ? ` (từ ${hi.since})` : ""}`,
    `- Số mục: ${p.degrees.length} học vị, ${p.work.length} công tác, ${p.projects.length} đề tài, ${p.publications.length} công bố (${p.publications.filter((x) => x.fileId).length} có PDF đính kèm), ${p.awards.length} giải thưởng`,
    `- Còn thiếu: ${missing.length ? missing.join(", ") : "không có mục chính nào thiếu"}`,
    `- Lỗi dữ liệu cần sửa: ${errors.length ? errors.join(" | ") : "không"}`,
  ].join("\n");
}

function fallbackReply(question: string, admin: boolean) {
  const hits = matchKb(question, admin, 2);
  if (!hits.length) {
    return `Mình có thể hướng dẫn các mục sau, bạn muốn hỏi mục nào?\n\n${topicMenu(admin)}`;
  }
  return hits.map((h) => `${h.title}\n${h.answer}`).join("\n\n");
}

export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const admin = isAdminUser(user);
  const body = (await req.json().catch(() => ({}))) as { messages?: { role: string; content: string }[] };
  const messages: ChatMsg[] = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content.slice(0, 2000) }));
  // API yêu cầu tin nhắn đầu là của người dùng
  while (messages.length && messages[0].role !== "user") messages.shift();
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") return json({ error: "Thiếu câu hỏi" }, 400);

  if (aiEnabled()) {
    try {
      const context = await userContext(user.id, user.name, admin);
      const reply = await claude({ system: systemPrompt({ isAdmin: admin, context, school: schoolOf(user).name }), messages, maxTokens: 900 });
      if (reply.trim()) return json({ reply: reply.trim(), mode: "ai" });
    } catch {
      /* AI bận/lỗi: rơi về trả lời tự động bên dưới */
    }
  }
  return json({
    reply: fallbackReply(String(last.content), admin),
    mode: "basic",
  });
}
