import "server-only";
import { encryptBackup } from "./backup-crypto";
import { readDb } from "./db";
import { deleteFile, ensureFolder, listFiles, uploadFile } from "./drive";
import { readFileBytes } from "./storage";

/**
 * Sao lưu lên Google Drive (xem docs/huong-dan-sao-luu-google-drive.md).
 *  - Dữ liệu: MỘT tệp JSON đầy đủ (tài khoản, hồ sơ, thông báo, nhật ký, cài đặt trường) mỗi lần; giữ BACKUP_KEEP bản gần nhất (mặc định 12).
 *  - PDF bài báo: sao chép tăng dần (chỉ file chưa có trên Drive), tối đa BACKUP_PDF_PER_RUN file mỗi lần (mặc định 25) để không quá thời gian của hàm.
 * Cấu trúc trên Drive:  LLKH-backup / du-lieu / llkh-du-lieu-<thời điểm>.json   và   LLKH-backup / file-pdf / <userId>__<tên>.pdf
 * BACKUP_PASSPHRASE (tuỳ chọn): bật thì tệp dữ liệu được mã hoá AES-256 (đuôi .json.enc); PDF không mã hoá.
 */
export const BACKUP_FORMAT = "llkh-backup/1";
const ROOT = "LLKH-backup";
const DATA_PREFIX = "llkh-du-lieu-";

const int = (v: string | undefined, d: number) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : d);

export interface DbBackupResult {
  name: string;
  bytes: number;
  counts: { users: number; profiles: number; notifications: number; audit: number; settings: number };
  encrypted: boolean;
  kept: number;
  deleted: number;
}

export async function backupDb(): Promise<DbBackupResult> {
  const db = await readDb({ audit: true }); // không có phạm vi = TOÀN BỘ dữ liệu
  const counts = {
    users: db.users.length,
    profiles: Object.keys(db.profiles).length,
    notifications: db.notifications.length,
    audit: db.audit.length,
    settings: Object.keys(db.settings ?? {}).length,
  };
  const exportedAt = new Date().toISOString();
  const json = Buffer.from(JSON.stringify({ format: BACKUP_FORMAT, exportedAt, counts, ...db }), "utf8");
  const pass = process.env.BACKUP_PASSPHRASE ?? "";
  const body = pass ? encryptBackup(json, pass) : json;
  const stamp = exportedAt.replace(/[:.]/g, "-").replace(/-\d{3}Z$/, "Z");
  const name = `${DATA_PREFIX}${stamp}.json${pass ? ".enc" : ""}`;

  const folder = await ensureFolder("du-lieu", await ensureFolder(ROOT));
  await uploadFile(folder, name, body, pass ? "application/octet-stream" : "application/json");

  // Xoay vòng: chỉ xoá bản cũ SAU khi bản mới đã tải lên thành công; bản rỗng (0 người dùng) không được đẩy bản tốt ra khỏi danh sách giữ lại
  const all = (await listFiles(folder, DATA_PREFIX)).sort((a, b) => b.name.localeCompare(a.name));
  const keep = int(process.env.BACKUP_KEEP, 12);
  let deleted = 0;
  if (counts.users > 0) {
    for (const f of all.slice(keep)) {
      await deleteFile(f.id);
      deleted++;
    }
  }
  return { name, bytes: body.length, counts, encrypted: Boolean(pass), kept: all.length - deleted, deleted };
}

export interface PdfBackupResult {
  referenced: number;
  alreadyOnDrive: number;
  uploaded: number;
  missing: number;
  remaining: number;
  bytes: number;
}

const PDF_PATH = /^[\w-]+\/[\w.-]+\.pdf$/;
export const driveNameOf = (path: string) => path.replace("/", "__");

export async function backupPdfs(): Promise<PdfBackupResult> {
  const limit = int(process.env.BACKUP_PDF_PER_RUN, 25);
  const budget = int(process.env.BACKUP_BUDGET_MS, 45_000);
  const t0 = Date.now();
  const db = await readDb();
  const paths = new Set<string>();
  for (const p of Object.values(db.profiles)) for (const pub of p.publications ?? []) if (pub.fileId && PDF_PATH.test(pub.fileId)) paths.add(pub.fileId);

  const folder = await ensureFolder("file-pdf", await ensureFolder(ROOT));
  const have = new Set((await listFiles(folder)).map((f) => f.name));
  const todo = [...paths].filter((p) => !have.has(driveNameOf(p)));
  const res: PdfBackupResult = { referenced: paths.size, alreadyOnDrive: paths.size - todo.length, uploaded: 0, missing: 0, remaining: 0, bytes: 0 };

  let i = 0;
  for (; i < todo.length; i++) {
    if (res.uploaded >= limit || Date.now() - t0 > budget) break;
    const data = await readFileBytes(todo[i]);
    if (!data) {
      res.missing++; // hồ sơ còn tham chiếu nhưng file đã mất trong kho: ghi nhận, không dừng cả đợt
      continue;
    }
    await uploadFile(folder, driveNameOf(todo[i]), data, "application/pdf");
    res.uploaded++;
    res.bytes += data.length;
  }
  res.remaining = todo.length - i;
  return res;
}
