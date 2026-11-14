import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * Mã hoá bản sao lưu bằng mật khẩu (AES-256-GCM, khoá dẫn xuất bằng scrypt). TUỲ CHỌN: chỉ dùng khi đặt BACKUP_PASSPHRASE.
 * Định dạng tệp: "LLKHENC1" (8 byte) + salt (16) + iv (12) + authTag (16) + dữ liệu đã mã hoá.
 * Không import "server-only" để công cụ khôi phục (scripts/restore-backup.mjs) dùng chung được.
 */
const MAGIC = Buffer.from("LLKHENC1");

export const isEncryptedBackup = (b: Buffer) => b.length > 52 && b.subarray(0, 8).equals(MAGIC);

export function encryptBackup(data: Buffer, passphrase: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", scryptSync(passphrase, salt, 32), iv);
  const enc = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), enc]);
}

/** Giải mã; sai mật khẩu hoặc tệp bị sửa thì ném lỗi (GCM tự xác thực toàn vẹn). */
export function decryptBackup(blob: Buffer, passphrase: string): Buffer {
  if (!isEncryptedBackup(blob)) throw new Error("Tệp không phải bản sao lưu đã mã hoá.");
  const salt = blob.subarray(8, 24);
  const iv = blob.subarray(24, 36);
  const tag = blob.subarray(36, 52);
  const decipher = createDecipheriv("aes-256-gcm", scryptSync(passphrase, salt, 32), iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(blob.subarray(52)), decipher.final()]);
  } catch {
    throw new Error("Sai mật khẩu hoặc tệp sao lưu bị hỏng.");
  }
}
