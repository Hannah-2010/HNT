// Dựng từng trang PDF thành PNG bằng MuPDF để kiểm tra bằng mắt. Dùng: node scripts/render-pdf.mjs <file.pdf> <tiền-tố-ảnh> [scale]
import { readFileSync, writeFileSync } from "node:fs";
import * as mupdf from "mupdf";

const [file, prefix, scaleArg] = process.argv.slice(2);
const doc = mupdf.Document.openDocument(readFileSync(file), "application/pdf");
const scale = Number(scaleArg ?? 1.5);
const n = doc.countPages();
for (let i = 0; i < n; i++) {
  const pix = doc.loadPage(i).toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
  writeFileSync(`${prefix}-p${i + 1}.png`, pix.asPNG());
}
console.log("trang:", n);
