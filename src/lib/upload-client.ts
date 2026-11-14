/** Tải một file PDF lên kho lưu trữ của hệ thống. Trả về đường dẫn lưu để gắn vào công bố. */
export async function uploadPdf(file: File): Promise<{ path: string; name: string }> {
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") throw new Error("Chỉ nhận file PDF.");
  if (file.size > 10 * 1024 * 1024) throw new Error("File phải nhỏ hơn 10MB.");

  const sign = await fetch("/api/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: file.name, size: file.size, type: file.type }),
  });
  const info = (await sign.json()) as { mode?: "remote" | "local"; driver?: "r2" | "supabase"; path?: string; uploadUrl?: string; error?: string };
  if (!sign.ok || !info.path) throw new Error(info.error ?? "Không xin được quyền tải file.");

  if (info.mode === "remote" && info.uploadUrl && info.driver === "r2") {
    // R2: PUT thẳng nội dung file. Loại file và kích thước đã được ký trong URL nên phải gửi đúng.
    const up = await fetch(info.uploadUrl, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: file });
    if (!up.ok) throw new Error(`Tải file lên kho lưu trữ thất bại (${up.status}).`);
  } else if (info.mode === "remote" && info.uploadUrl) {
    const fd = new FormData();
    fd.append("cacheControl", "3600");
    fd.append("", file);
    const up = await fetch(info.uploadUrl, { method: "PUT", body: fd });
    if (!up.ok) throw new Error(`Tải file lên kho lưu trữ thất bại (${up.status}).`);
  } else {
    const fd = new FormData();
    fd.set("file", file);
    fd.set("path", info.path);
    const up = await fetch("/api/files", { method: "PUT", body: fd });
    if (!up.ok) throw new Error(((await up.json()) as { error?: string }).error ?? "Tải file thất bại.");
  }
  return { path: info.path, name: file.name };
}
