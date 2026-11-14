import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { AWARD_KINDS } from "./constants";
import { TINOS_BOLD_B64, TINOS_ITALIC_B64, TINOS_REGULAR_B64 } from "./pdf-fonts";
import { DEGREE_RANK, highestQualification } from "./rules";
import type { Degree, Profile } from "./types";

/**
 * Xuất Lý lịch khoa học PDF theo ĐÚNG mẫu "Scientist_Profile" (Phụ lục III – Bộ GD&ĐT):
 *  - A4, Times New Roman 12pt (Tinos: số đo chữ trùng Times New Roman), số trang Courier New 13pt ở đầu trang.
 *  - Tọa độ các cột/dòng lấy từ tệp mẫu (đơn vị pt, gốc dưới-trái). Giá trị đứng ngay sau nhãn trên cùng một dòng,
 *    KHÔNG có dấu chấm đệm; ô trống thì để trống.
 *  - Bảng khung 0,5pt với cột/hàng như mẫu; hàng dữ liệu tự giãn theo nội dung.
 */
const W = 595.3;
const H = 842;
const L = 79.5; // lề trái của văn bản (x của chữ trong mẫu)
const R = 545.5; // mép phải của văn bản (vùng chữ 79,2 → 545,5pt, bằng bề rộng bảng)
const COL2 = 332; // cột phải của các dòng 2 cột
const PITCH = 19.804; // khoảng cách giữa 2 dòng trường thông tin ((560,6 − 65,5) / 25 dòng trong mẫu)
const LEAD = 13.8; // khoảng cách giữa các dòng khi xuống dòng trong cùng một trường
const BOTTOM = 54; // dòng chữ thấp nhất cho phép (baseline)
const TOP = 766.8; // baseline dòng đầu mỗi trang
const BLACK = rgb(0, 0, 0);

// Cột bảng (mép trái các cột + mép phải), trích từ mẫu
const T_WORK = [73.8, 200.8, 362.8, 540.5];
const T_PROJ = [73.8, 107.5, 256.5, 334.4, 433.6, 540.5];
const T_PUB = [73.8, 107.5, 299.8, 385.3, 540.5];
const T_BOOK = [73.8, 107.5, 299.8, 385.3, 540.5];
const T_AWARD = [73.8, 107.5, 256.5, 385.3, 433.6, 540.5];

const dmy = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};
const my = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[2]}/${m[1]}` : iso;
};
const clean = (s: string) =>
  Array.from(s ?? "")
    .filter((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      return !(c <= 8 || c === 11 || c === 12 || (c >= 14 && c <= 31) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202f) || c === 0xfe0f || c >= 0x1f000);
    })
    .join("");

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  mono: PDFFont;
}

class Page {
  doc!: PDFDocument;
  f!: Fonts;
  page!: PDFPage;
  n = 0;
  y = TOP;

  static async create() {
    const p = new Page();
    p.doc = await PDFDocument.create();
    p.doc.registerFontkit(fontkit);
    p.f = {
      regular: await p.doc.embedFont(Buffer.from(TINOS_REGULAR_B64, "base64"), { subset: false }),
      bold: await p.doc.embedFont(Buffer.from(TINOS_BOLD_B64, "base64"), { subset: false }),
      italic: await p.doc.embedFont(Buffer.from(TINOS_ITALIC_B64, "base64"), { subset: false }),
      mono: await p.doc.embedFont(StandardFonts.Courier),
    };
    p.newPage();
    return p;
  }

  newPage() {
    this.page = this.doc.addPage([W, H]);
    this.n++;
    this.y = TOP;
    // Số trang: Courier New 13pt, giữa đầu trang (x=308, y=795 như mẫu)
    this.page.drawText(String(this.n), { x: 308, y: 795, size: 13, font: this.f.mono, color: BLACK });
  }

  /** Bảo đảm còn chỗ cho `need` pt phía dưới baseline hiện tại, nếu không thì sang trang mới. */
  fit(need: number) {
    if (this.y - need < BOTTOM) this.newPage();
  }

  text(s: string, x: number, y: number, font: PDFFont, size = 12) {
    const t = clean(s);
    if (t) this.page.drawText(t, { x, y, size, font, color: BLACK });
  }

  width(s: string, font: PDFFont, size = 12) {
    return font.widthOfTextAtSize(clean(s), size);
  }

  /** Ngắt dòng theo từ: dòng đầu bắt đầu ở x0, các dòng sau ở xCont, giới hạn phải xMax. */
  wrap(s: string, font: PDFFont, size: number, x0: number, xCont: number, xMax: number): string[] {
    const words = clean(s).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    let x = x0;
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      const wd = this.width(test, font, size);
      if (cur && x + wd > xMax) {
        lines.push(cur);
        cur = w;
        x = xCont;
      } else cur = test;
    }
    if (cur || !lines.length) lines.push(cur);
    return lines;
  }

  /** Vẽ "Nhãn: giá trị" tại (x, y); trả số dòng đã dùng. Giá trị bắt đầu ngay sau nhãn + một khoảng trắng. */
  field(label: string, value: string, x: number, y: number, xMax: number, labelFont = this.f.regular): number {
    this.text(label, x, y, labelFont);
    const start = x + this.width(`${label} `, labelFont);
    const v = clean(value).trim();
    if (!v) return 1;
    const lines = this.wrap(v, this.f.regular, 12, start, x, xMax);
    lines.forEach((ln, i) => this.text(ln, i === 0 ? start : x, y - i * LEAD, this.f.regular));
    return lines.length;
  }

  /** Một dòng hai cột (trái ở L, phải ở xr). */
  row2(left: [string, string], right: [string, string] | null, xr = COL2) {
    this.fit(0);
    const nl = this.field(left[0], left[1], L, this.y, xr - 8);
    const nr = right ? this.field(right[0], right[1], xr, this.y, R) : 1;
    this.y -= PITCH + (Math.max(nl, nr) - 1) * LEAD;
  }

  /** Một dòng một cột. */
  row1(label: string, value: string, x = L) {
    this.fit(0);
    const n = this.field(label, value, x, this.y, R);
    this.y -= PITCH + (n - 1) * LEAD;
  }

  /** Dòng gạch đầu dòng: "-" ở L, nội dung từ 97. */
  dash(label: string, value: string) {
    this.fit(0);
    this.text("-", L, this.y, this.f.regular);
    const n = this.field(label, value, 97, this.y, R);
    this.y -= PITCH + (n - 1) * LEAD;
  }

  heading(t: string) {
    this.fit(0);
    this.text(t, L, this.y, this.f.bold);
    this.y -= PITCH;
  }

  /** Mục "1. Đại học:" — số thứ tự ở L, tiêu đề đậm từ 97. */
  numbered(no: string, t: string) {
    this.fit(0);
    this.text(no, L, this.y, this.f.bold);
    this.text(t, 97, this.y, this.f.bold);
    this.y -= PITCH;
  }

  /**
   * Vẽ bảng khung 0,5pt. `header` là mảng dòng đã ngắt sẵn của từng ô (in đậm, căn giữa).
   * `rows` là dữ liệu; `minRow` là chiều cao tối thiểu của hàng dữ liệu; `emptyRow` vẽ một hàng trống như mẫu.
   * Trả về toạ độ y của mép dưới bảng.
   */
  table(cols: number[], header: string[][], rows: string[][], opt: { minRow: number; emptyRow: boolean; center?: number[] }) {
    const size = 12;
    const hLines = Math.max(...header.map((h) => h.length));
    const headH = 17.4 + (hLines - 1) * 13.8 + 2.9;
    const widths = cols.slice(1).map((c, i) => c - cols[i]);
    const center = new Set(opt.center ?? [0]);

    const vline = (x: number, y1: number, y2: number) =>
      this.page.drawLine({ start: { x, y: y1 }, end: { x, y: y2 }, thickness: 0.5, color: BLACK });
    const hline = (y: number) =>
      this.page.drawLine({ start: { x: cols[0], y }, end: { x: cols[cols.length - 1], y }, thickness: 0.5, color: BLACK });

    const drawHeader = () => {
      const top = this.y;
      hline(top);
      header.forEach((lines, i) => {
        lines.forEach((ln, k) => {
          const w = this.width(ln, this.f.bold, size);
          this.text(ln, cols[i] + (widths[i] - w) / 2, top - 17.4 - k * 13.8, this.f.bold, size);
        });
      });
      cols.forEach((x) => vline(x, top, top - headH));
      hline(top - headH);
      this.y = top - headH;
    };

    // Chiều cao hàng dữ liệu
    const measure = (cells: string[]) => {
      const lines = cells.map((c, i) => this.wrap(c, this.f.regular, size, 0, 0, widths[i] - 10.8));
      const n = Math.max(1, ...lines.map((l) => l.length));
      return { lines, h: Math.max(opt.minRow, 3.8 + n * LEAD + 2.8) };
    };

    this.fit(headH + opt.minRow + 6);
    drawHeader();
    const data = rows.length ? rows : opt.emptyRow ? [header.map(() => "")] : [];
    for (const r of data) {
      const m = measure(r);
      if (this.y - m.h < BOTTOM) {
        this.newPage();
        this.y -= 8.5;
        drawHeader();
      }
      const top = this.y;
      m.lines.forEach((ls, i) => {
        ls.forEach((ln, k) => {
          const w = this.width(ln, this.f.regular, size);
          const tx = center.has(i) ? cols[i] + (widths[i] - w) / 2 : cols[i] + 5.4;
          this.text(ln, tx, top - 14.4 - k * LEAD, this.f.regular, size);
        });
      });
      cols.forEach((x) => vline(x, top, top - m.h));
      hline(top - m.h);
      this.y = top - m.h;
    }
    return this.y;
  }
}

const byLevel = (ds: Degree[], level: Degree["level"]) =>
  ds.filter((d) => d.level === level).sort((a, b) => b.year.localeCompare(a.year));

export async function buildCvPdf(p: Profile, opt: { books: boolean; awards: boolean; ministry: string }): Promise<Uint8Array> {
  const d = await Page.create();
  const { regular, bold, italic } = d.f;
  const b = p.basic;
  const hi = highestQualification(p);
  const degs = [...p.degrees].sort((a, c) => DEGREE_RANK[c.level] - DEGREE_RANK[a.level]);
  const top = degs[0];

  const now = new Date();
  const dateLine = (dots: string) => `${dots}, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;

  // ---- Đầu trang 1: cột trái = cơ quan chủ quản (theo trường) + tên cơ sở đào tạo (lấy từ cơ quan công tác); cột phải = quốc hiệu ----
  const HY = TOP; // baseline dòng đầu
  const STEP = 14.9;
  const LEFT_CX = 182; // tâm cột trái (vùng chữ 79,5 → 285pt)
  const centered = (s: string, y: number) => d.text(s, LEFT_CX - d.width(s, bold, 13) / 2, y, bold, 13);
  const ministry = opt.ministry.trim().toUpperCase(); // rỗng với trường tư thục/tôn giáo/nước ngoài: bỏ dòng này (mẫu ghi "nếu có")
  if (ministry) centered(ministry, HY);
  const orgName = (b.workUnit || "").trim().toUpperCase();
  const orgFirst = ministry ? 1 : 0; // dòng đầu của tên cơ sở đào tạo
  const orgLines = d.wrap(orgName, bold, 13, 79.5, 79.5, 285).slice(0, 4);
  orgLines.forEach((ln, i) => centered(ln, HY - STEP * (i + orgFirst)));
  d.text("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", 294.1, HY, bold, 13);
  d.text("Độc lập - Tự do - Hạnh phúc", 346.4, HY - STEP, bold, 13);
  d.text("————————————", 348.1, HY - STEP * 2, bold, 13);
  d.text(dateLine("……."), 336.8, HY - STEP * 3, italic, 13);
  const blockBottom = HY - STEP * Math.max(3, orgLines.length - 1 + orgFirst);
  const ruleY = blockBottom - 11;
  d.page.drawLine({ start: { x: 44, y: ruleY }, end: { x: 574.3, y: ruleY }, thickness: 0.75, color: BLACK });
  d.text("LÝ LỊCH KHOA HỌC", 251.7, ruleY - 22.7, bold);
  d.y = ruleY - 62.3;

  // ---- I. Lý lịch sơ lược ----
  d.heading("I. LÝ LỊCH SƠ LƯỢC");
  d.row2(["Họ và tên:", b.fullName], ["Giới tính:", b.gender]);
  d.row2(["Ngày, tháng, năm sinh:", dmy(b.birthDate)], ["Nơi sinh:", b.birthPlace]);
  d.row2(["Quê quán:", b.hometown], ["Dân tộc:", b.ethnicity]);
  d.row2(["Học vị cao nhất:", top ? hi.label : ""], ["Năm, nước nhận học vị:", top ? [top.year, top.country].filter(Boolean).join(", ") : ""]);
  d.row2(["Chức danh khoa học cao nhất:", b.academicTitle], ["Năm bổ nhiệm:", b.academicTitleYear]);
  d.row1("Chức vụ (hiện tại hoặc trước khi nghỉ hưu):", b.position);
  d.row1("Đơn vị công tác (hiện tại hoặc trước khi nghỉ hưu):", [b.department, b.faculty, b.workUnit].filter(Boolean).join(", "));
  d.row1("Chỗ ở riêng hoặc địa chỉ liên lạc:", b.address);
  // Điện thoại: CQ ở 79, NR ở 283, DĐ ở 407 (như mẫu)
  d.fit(0);
  d.field("Điện thoại liên hệ: CQ:", b.phoneOffice, L, d.y, 278);
  d.field("NR:", b.phoneHome, 283, d.y, 402);
  d.field("DĐ:", b.phoneMobile, 407, d.y, R);
  d.y -= PITCH;
  d.row2(["Fax:", b.fax], ["Email:", b.email]);

  // ---- II. Quá trình đào tạo ----
  d.heading("II. QUÁ TRÌNH ĐÀO TẠO");
  d.numbered("1.", "Đại học:");
  const unis = byLevel(p.degrees, "dai-hoc");
  const u1 = unis[0];
  d.row1("Hệ đào tạo:", u1?.system ?? "");
  d.row1("Nơi đào tạo:", u1?.institution ?? "");
  d.row1("Ngành học:", u1?.major ?? "");
  d.row2(["Nước đào tạo:", u1?.country ?? ""], ["Năm tốt nghiệp:", u1?.year ?? ""]);
  const u2 = unis[1];
  d.row2(["Bằng đại học 2:", u2 ? [u2.major, u2.institution].filter(Boolean).join(" - ") : ""], ["Năm tốt nghiệp:", u2?.year ?? ""]);
  unis.slice(2).forEach((u, i) => {
    d.row2([`Bằng đại học ${i + 3}:`, [u.major, u.institution].filter(Boolean).join(" - ")], ["Năm tốt nghiệp:", u.year]);
  });

  d.numbered("2.", "Sau đại học");
  const post = (lv: "thac-si" | "tien-si", majorLabel: string, thesisLabel: string) => {
    const list = byLevel(p.degrees, lv);
    const items = list.length ? list : [undefined];
    for (const x of items) {
      d.dash(majorLabel, x?.major ?? "");
      d.row2(["Năm cấp bằng:", x?.year ?? ""], ["Nơi đào tạo:", x ? [x.institution, x.country && x.country !== "Việt Nam" ? x.country : ""].filter(Boolean).join(", ") : ""], 295);
      d.dash(thesisLabel, x?.thesis ?? "");
    }
  };
  post("thac-si", "Thạc sĩ ngành/chuyên ngành:", "Tên luận văn:");
  post("tien-si", "Tiến sĩ chuyên ngành:", "Tên luận án:");

  // "3. Ngoại ngữ :" cùng dòng với ngoại ngữ thứ nhất; các ngoại ngữ sau xuống dòng, "n." ở x=177, mức độ ở x=333
  d.fit(0);
  d.text("3. Ngoại ngữ", L, d.y, bold);
  d.text(":", 144.4, d.y, bold);
  const langs = p.languages.length ? p.languages : [undefined];
  let ly = d.y;
  let extra = 0; // số dòng phụ của ngoại ngữ trước (mức độ dài tự xuống dòng)
  langs.forEach((l, i) => {
    if (i > 0) {
      ly -= PITCH + extra * LEAD;
      if (ly < BOTTOM) {
        d.newPage();
        ly = d.y;
      }
    }
    d.text(`${i + 1}.`, 177, ly, regular);
    if (l) d.text(l.language, 189, ly, regular);
    extra = d.field("Mức độ sử dụng:", l ? [l.level, l.note].filter(Boolean).join(" - ") : "", 333, ly, R) - 1;
  });
  ly -= extra * LEAD;
  d.y = ly - PITCH;

  // ---- III. Quá trình công tác ----
  d.fit(PITCH + 60); // cần chỗ cho tiêu đề + đầu bảng; nếu không thì sang trang mới (như mẫu)
  d.fit(0);
  d.text("III. QUÁ TRÌNH CÔNG TÁC CHUYÊN", L, d.y, bold);
  d.text("MÔN", 315.8, d.y, bold);
  d.y -= 8.9; // mép trên bảng (đường kẻ) cách baseline tiêu đề 8,9pt như mẫu
  let bottom = d.table(
    T_WORK,
    [["Thời gian"], ["Đơn vị công tác"], ["Công việc đảm nhiệm"]],
    [...p.work]
      .sort((a, c) => c.from.localeCompare(a.from))
      .map((w) => [`${my(w.from)} - ${w.to ? my(w.to) : "nay"}`, w.unit, [w.role, w.desc].filter(Boolean).join(" - ")]),
    { minRow: 20.4, emptyRow: true, center: [] },
  );

  // ---- IV. Nghiên cứu khoa học ----
  d.y = bottom - 37.25;
  d.fit(120);
  d.heading("IV. QUÁ TRÌNH NGHIÊN CỨU KHOA HỌC");
  const para = (no: string, text: string) => {
    const lines = d.wrap(text, regular, 12, 97, L, R);
    d.fit(LEAD * lines.length + 12);
    d.text(no, L, d.y, regular);
    lines.forEach((ln, i) => d.text(ln, i === 0 ? 97 : L, d.y - i * LEAD, regular));
    d.y -= (lines.length - 1) * LEAD;
  };
  para("1.", "Các đề tài nghiên cứu khoa học đã và đang tham gia (thuộc danh mục Hội đồng Chức danh giáo sư nhà nước quy định):");
  d.y -= 8.85;
  bottom = d.table(
    T_PROJ,
    [["TT"], ["Tên đề tài nghiên cứu"], ["Năm bắt", "đầu/Năm", "hoàn thành"], ["Đề tài cấp (NN,", "Bộ, ngành,", "trường)"], ["Trách nhiệm", "tham gia trong đề", "tài"]],
    p.projects.map((x, i) => [String(i + 1), x.name, [x.startYear, x.endYear].filter(Boolean).join("/"), x.level, x.role]),
    { minRow: 24.6, emptyRow: true, center: [0] },
  );

  d.y = bottom - 23.45;
  d.fit(80);
  const papers = p.publications.filter((x) => x.kind !== "book");
  para("2.", "Các công trình khoa học đã công bố (thuộc danh mục Hội đồng Chức danh giáo sư nhà nước quy định): Tên công trình, năm công bố, nơi công bố.");
  d.y -= 8.85;
  bottom = d.table(
    T_PUB,
    [["TT"], ["Tên công trình"], ["Năm công bố"], ["Tên tạp chí"]],
    papers.map((x, i) => [String(i + 1), x.title, x.year, x.venue]),
    { minRow: 20.4, emptyRow: false, center: [0, 2] },
  );

  // ---- V. (tuỳ chọn) Giáo trình, sách và giải thưởng — cùng kiểu trình bày ----
  if (opt.books || opt.awards) {
    d.y = bottom - 37.25;
    d.fit(110);
    d.heading("V. GIÁO TRÌNH, SÁCH VÀ GIẢI THƯỞNG");
    if (opt.books) {
      para("1.", "Sách, giáo trình đã xuất bản: Tên giáo trình/sách, năm xuất bản, nơi xuất bản.");
      d.y -= 8.85;
      bottom = d.table(
        T_BOOK,
        [["TT"], ["Tên giáo trình/sách"], ["Năm xuất bản"], ["Nơi xuất bản"]],
        p.publications.filter((x) => x.kind === "book").map((x, i) => [String(i + 1), x.title, x.year, x.venue]),
        { minRow: 20.4, emptyRow: false, center: [0, 2] },
      );
      d.y = bottom - 23.45;
    }
    if (opt.awards) {
      d.fit(90);
      para(opt.books ? "2." : "1.", "Giải thưởng khoa học và công nghệ, chuyển giao công nghệ:");
      d.y -= 8.85;
      bottom = d.table(
        T_AWARD,
        [["TT"], ["Tên giải thưởng/công nghệ"], ["Nơi cấp/áp dụng"], ["Năm"], ["Nội dung"]],
        p.awards.map((a, i) => [String(i + 1), `${a.name} (${AWARD_KINDS[a.kind]})`, a.issuer, a.year, a.content]),
        { minRow: 20.4, emptyRow: false, center: [0, 3] },
      );
    }
  }

  // ---- Phần ký tên (đúng tọa độ mẫu so với mép dưới bảng) ----
  d.y = bottom - 37.15;
  d.fit(42);
  d.text(dateLine("………."), 310.6, d.y, italic);
  d.text("Xác nhận của cơ quan", 79.5, d.y - 19.8, bold);
  d.text("Người khai kí tên", 353.6, d.y - 19.8, bold);
  d.text("(Ghi rõ chức danh, học vị)", 334.4, d.y - 39.7, italic);

  d.doc.setTitle(`Lý lịch khoa học - ${b.fullName}`);
  d.doc.setCreator("Hồ sơ khoa học");
  return d.doc.save();
}
