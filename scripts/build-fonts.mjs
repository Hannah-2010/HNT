// Nhúng font Tinos (Apache-2.0, tương thích số đo Times New Roman, đủ dấu tiếng Việt) thành module TS
// để xuất PDF phía server không phụ thuộc hệ thống tệp. Chạy: node scripts/build-fonts.mjs
import { readFileSync, writeFileSync } from "node:fs";

const dir = "node_modules/@expo-google-fonts/tinos";
const files = {
  regular: `${dir}/400Regular/Tinos_400Regular.ttf`,
  bold: `${dir}/700Bold/Tinos_700Bold.ttf`,
  italic: `${dir}/400Regular_Italic/Tinos_400Regular_Italic.ttf`,
};
let out = "// Tạo bởi scripts/build-fonts.mjs — KHÔNG sửa tay. Font Tinos © Google, Apache License 2.0.\n";
for (const [k, f] of Object.entries(files)) {
  const b64 = readFileSync(f).toString("base64");
  out += `export const TINOS_${k.toUpperCase()}_B64 = "${b64}";\n`;
  console.log(k, Math.round(b64.length / 1024), "KB base64");
}
writeFileSync("src/lib/pdf-fonts.ts", out);
