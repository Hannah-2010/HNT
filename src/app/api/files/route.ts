import type { NextRequest } from "next/server";
import { canView } from "@/lib/access";
import { readDb } from "@/lib/db";
import { apiUser, json, unauthorized } from "@/lib/session";
import {
  MAX_BYTES,
  MAX_FILES_PER_USER,
  canAccess,
  createSignedDownload,
  createSignedUpload,
  newPath,
  readLocal,
  removeLocal,
  removeRemote,
  saveLocal,
  storageDriver,
} from "@/lib/storage";

/** Bước 1: xin quyền tải lên. Trả {mode, path, uploadUrl?}. */
export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { name?: string; size?: number; type?: string };
  const name = String(body.name ?? "");
  if (!/\.pdf$/i.test(name) && body.type !== "application/pdf") return json({ error: "Chỉ nhận file PDF" }, 400);
  if (!body.size || body.size > MAX_BYTES) return json({ error: `File phải nhỏ hơn ${MAX_BYTES / 1024 / 1024}MB` }, 400);
  // Giới hạn mềm: số file PDF mỗi giảng viên (đếm theo các công bố đã đính kèm file)
  const mine = (await readDb({ userId: user.id })).profiles[user.id];
  if ((mine?.publications ?? []).filter((x) => x.fileId).length >= MAX_FILES_PER_USER) {
    return json({ error: `Bạn đã đính kèm tối đa ${MAX_FILES_PER_USER} file PDF. Hãy xoá bớt file không cần thiết (bài đã có DOI/đường dẫn thì không cần đính kèm PDF).` }, 422);
  }

  const p = newPath(user.id);
  const driver = storageDriver();
  if (driver !== "local") {
    try {
      return json({ mode: "remote", driver, path: p, uploadUrl: await createSignedUpload(p, body.size) });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "Lỗi kho lưu trữ" }, 502);
    }
  }
  return json({ mode: "local", path: p });
}

/** Chế độ cục bộ: nhận file trực tiếp (multipart: file, path). */
export async function PUT(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  if (storageDriver() !== "local") return json({ error: "Dùng liên kết tải lên của kho lưu trữ" }, 400);
  const form = await req.formData();
  const file = form.get("file");
  const p = String(form.get("path") ?? "");
  if (!(file instanceof File) || !canAccess(p, user.id, false)) return json({ error: "Yêu cầu không hợp lệ" }, 400);
  if (file.size > MAX_BYTES) return json({ error: `File phải nhỏ hơn ${MAX_BYTES / 1024 / 1024}MB` }, 400);
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 4).toString() !== "%PDF") return json({ error: "File không phải PDF hợp lệ" }, 400);
  await saveLocal(p, buf);
  return json({ ok: true, path: p });
}

/** Xem/tải file: chủ sở hữu hoặc admin. */
export async function GET(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const p = req.nextUrl.searchParams.get("path") ?? "";
  if (!canAccess(p, user.id, user.role !== "user")) return json({ error: "Không có quyền" }, 403);
  // Admin chỉ xem file của giảng viên cùng trường; quản lý đơn vị chỉ xem file của giảng viên trong phạm vi.
  if (!p.startsWith(`${user.id}/`)) {
    // Đường dẫn file có dạng <userId>/<tên>.pdf: chỉ đọc đúng chủ file, không đọc cả bảng người dùng
    const db = await readDb({ userId: p.split("/")[0] });
    const owner = db.users.find((u) => p.startsWith(`${u.id}/`));
    if (!owner || !canView(user, { user: owner, profile: db.profiles[owner.id] })) return json({ error: "Không có quyền" }, 403);
  }

  if ((storageDriver() !== "local")) {
    const url = await createSignedDownload(p);
    if (!url) return json({ error: "Không tìm thấy file" }, 404);
    return Response.redirect(url, 302);
  }
  try {
    const data = await readLocal(p);
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, no-store" },
    });
  } catch {
    return json({ error: "Không tìm thấy file" }, 404);
  }
}

export async function DELETE(req: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const p = req.nextUrl.searchParams.get("path") ?? "";
  if (!canAccess(p, user.id, false)) return json({ error: "Không có quyền" }, 403);
  if ((storageDriver() !== "local")) await removeRemote(p);
  else await removeLocal(p);
  return json({ ok: true });
}
