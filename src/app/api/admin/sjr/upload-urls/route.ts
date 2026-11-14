import type { NextRequest } from "next/server";
import { r2UploadUrl } from "@/lib/r2";
import { shardKey, sjrDriver } from "@/lib/sjr";
import { validShardName } from "@/lib/sjr-parse";
import { adminSensitive, json } from "@/lib/session";

/**
 * Cấp URL ký sẵn để trình duyệt tải các tệp chỉ mục SJR của một năm THẲNG lên Cloudflare R2.
 * Mỗi URL chỉ ghi được đúng một tệp (sjr/<năm>/<3 hex>.json) với đúng loại và kích thước đã khai báo.
 */
export async function POST(req: NextRequest) {
  const gate = await adminSensitive(["admin", "developer"]);
  if (gate.res) return gate.res;
  if (sjrDriver() !== "r2") return json({ error: "Hệ thống chưa bật Cloudflare R2" }, 400);
  const body = (await req.json().catch(() => null)) as { year?: number; files?: { name?: string; size?: number }[] } | null;
  const year = Number(body?.year);
  if (!body || !Number.isInteger(year) || year < 2000 || year > new Date().getFullYear() + 1) return json({ error: "Năm không hợp lệ" }, 400);
  const files = body.files ?? [];
  if (!files.length || files.length > 300) return json({ error: "Số tệp mỗi lần phải từ 1 đến 300" }, 400);
  const urls: Record<string, string> = {};
  for (const f of files) {
    const size = Number(f.size);
    if (typeof f.name !== "string" || !validShardName(f.name) || !Number.isInteger(size) || size < 2 || size > 1_000_000) {
      return json({ error: "Tệp không hợp lệ" }, 400);
    }
    urls[f.name] = r2UploadUrl(shardKey(year, f.name), size, "application/json");
  }
  return json({ urls });
}
