// So sánh PDF xuất ra với tệp mẫu: từng dòng chữ (x, y, cỡ chữ, font) và đường kẻ bảng.
// Dùng: node scripts/compare-template.mjs <mau.pdf> <xuat.pdf>
import { readFileSync } from "node:fs";
import { getDocumentProxy } from "unpdf";

async function items(path) {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(path)));
  const out = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const tc = await page.getTextContent();
    for (const it of tc.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      out.push({ page: n, s: it.str.trim(), x: it.transform[4], y: it.transform[5], size: Math.hypot(it.transform[0], it.transform[1]), font: tc.styles[it.fontName]?.fontFamily, name: it.fontName });
    }
  }
  return { pages: pdf.numPages, out };
}
const [a, b] = await Promise.all([items(process.argv[2]), items(process.argv[3])]);
console.log(`Số trang: mẫu=${a.pages}, xuất=${b.pages}`);

// Gộp các đoạn chữ cùng trang + cùng baseline (±1pt) thành một dòng; chuẩn hoá khoảng trắng và ngày.
const norm = (s) =>
  s
    .replace(/ngày d+ tháng d+ năm d+/g, "ngày D tháng M năm Y")
    .replace(/s+(?=[ạảãàáâậầấẩẫăặằắẳẵẹẻẽèéêệềếểễịỉĩìíọỏõòóôộồốổỗơợờớởỡụủũùúưựừứửữỳỵỷỹýđ])/g, "")
    .replace(/s+/g, "");
function lines(items) {
  const out = [];
  for (const it of [...items].sort((p, q) => p.page - q.page || q.y - p.y || p.x - q.x)) {
    const last = out[out.length - 1];
    if (last && last.page === it.page && Math.abs(last.y - it.y) < 1) {
      last.text += " " + it.s;
      last.xs.push(it.x);
    } else out.push({ page: it.page, y: it.y, x: it.x, text: it.s, xs: [it.x], size: it.size });
  }
  return out;
}
const A = lines(a.out);
const B = lines(b.out);
let ok = 0, bad = 0;
for (const t of A) {
  const m = B.find((u) => u.page === t.page && norm(u.text) === norm(t.text) && Math.abs(u.y - t.y) < 1.0 && Math.abs(u.x - t.x) < 1.2);
  if (m) ok++;
  else {
    bad++;
    const near = B.find((u) => u.page === t.page && norm(u.text) === norm(t.text));
    const dxy = near ? `  xuất(x=${near.x.toFixed(1)}, y=${near.y.toFixed(1)})` : "  → KHÔNG có dòng này trong bản xuất";
    console.log(`LỆCH  trang ${t.page}  "${t.text.slice(0, 60)}"  mẫu(x=${t.x.toFixed(1)}, y=${t.y.toFixed(1)})${dxy}`);
  }
}
console.log(`
Khớp (văn bản + vị trí ±1pt): ${ok}/${ok + bad} dòng của mẫu`);
