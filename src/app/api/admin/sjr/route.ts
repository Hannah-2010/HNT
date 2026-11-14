import type { NextRequest } from "next/server";
import { logAudit, mutateDb } from "@/lib/db";
import { countYear, loadedYears, putBatch, recordYear, shardKey, sjrDriver, type SjrJournal } from "@/lib/sjr";
import { r2Get } from "@/lib/r2";
import { adminSensitive, apiUser, json, unauthorized } from "@/lib/session";

/** Danh sách năm dữ liệu SJR đã nạp. */
export async function GET() {
  if (!(await apiUser({ roles: ["admin", "developer"] }))) return unauthorized();
  const years = await loadedYears();
  const out = [];
  for (const y of years) out.push({ year: y, count: await countYear(y) });
  return json({ years: out, driver: sjrDriver() });
}

/** Nạp một lô tạp chí (trình duyệt cắt nhỏ tệp CSV rồi gửi từng lô). Lô cuối gửi done=true để ghi nhật ký. */
export async function POST(req: NextRequest) {
  const gate = await adminSensitive(["admin", "developer"]);
  if (gate.res) return gate.res;
  const body = (await req.json().catch(() => null)) as {
    year?: number;
    rows?: Record<string, SjrJournal>;
    done?: boolean;
    total?: number;
  } | null;
  const year = Number(body?.year);
  if (!body || !Number.isInteger(year) || year < 2000 || year > new Date().getFullYear() + 1) {
    return json({ error: "Năm không hợp lệ" }, 400);
  }
  if (sjrDriver() === "r2") {
    // Dữ liệu đã được trình duyệt tải thẳng lên R2; ở đây chỉ kiểm tra rồi ghi nhận năm đã nạp xong.
    const total = Number(body.total);
    if (!body.done || !Number.isInteger(total) || total < 1) return json({ error: "Thiếu số tạp chí" }, 400);
    try {
      for (const probe of ["000.json", "3ff.json"]) {
        if ((await r2Get(shardKey(year, probe))) === null) return json({ error: "Các tệp dữ liệu chưa được tải lên đầy đủ" }, 422);
      }
      await recordYear(year, total);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "Không ghi nhận được dữ liệu" }, 502);
    }
    await mutateDb((db) => logAudit(db, gate.user, "sjr:import", String(year), `${total} tạp chí (R2)`), { none: true });
    return json({ ok: true, saved: total });
  }
  const entries = Object.entries(body.rows ?? {});
  if (entries.length > 4000) return json({ error: "Lô quá lớn" }, 400);
  for (const [id, j] of entries) {
    if (!id.startsWith(`${year}:`) || typeof j?.title !== "string") return json({ error: "Dữ liệu không hợp lệ" }, 400);
  }
  try {
    await putBatch(year, body.rows ?? {});
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Không ghi được dữ liệu" }, 502);
  }
  if (body.done) {
    await mutateDb((db) => logAudit(db, gate.user, "sjr:import", String(year), `${body.total ?? "?"} tạp chí`), { none: true });
  }
  return json({ ok: true, saved: entries.length });
}
