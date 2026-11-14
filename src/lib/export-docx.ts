import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeightRule,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { AWARD_KINDS } from "./constants";
import { DEGREE_RANK, highestQualification } from "./rules";
import type { Degree, Profile } from "./types";

/**
 * Xuất Lý lịch khoa học (.docx) theo ĐÚNG mẫu "Scientist_Profile" (Phụ lục III – Bộ GD&ĐT), cùng bố cục với bản PDF:
 *  A4, Times New Roman 12pt, lề trái 79,2pt, số trang Courier New 13pt ở đầu trang, nhãn + giá trị cùng một dòng
 *  (không dấu chấm đệm), cột phải đặt bằng tab ở đúng vị trí của mẫu, bảng khung 0,5pt.
 * Đơn vị: twip (1pt = 20 twip). Vị trí tab = (x trong mẫu − 79,2pt) × 20.
 */
const FONT = "Times New Roman";
const SZ = 24; // 12pt
const SZ13 = 26; // 13pt
const tw = (pt: number) => Math.round(pt * 20);
const TAB = (x: number) => tw(x - 79.2); // x tuyệt đối trong trang → vị trí tab từ lề trái

const run = (text: string, o: { bold?: boolean; italics?: boolean; size?: number; font?: string } = {}) =>
  new TextRun({ text, font: o.font ?? FONT, size: o.size ?? SZ, bold: o.bold, italics: o.italics });

const dmy = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};
const my = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[2]}/${m[1]}` : iso;
};

// khoảng cách baseline→baseline của dòng trường thông tin là 19,79pt = 13,8 (dòng) + 6 (sau)
const AFTER = 120;

interface PO {
  tabs?: number[];
  after?: number;
  before?: number;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  indent?: { left?: number; right?: number; firstLine?: number };
  keepNext?: boolean;
  pageBreakBefore?: boolean;
  border?: boolean;
}

const para = (children: TextRun[], o: PO = {}) =>
  new Paragraph({
    children,
    alignment: o.align,
    spacing: { after: o.after ?? AFTER, before: o.before ?? 0 },
    tabStops: (o.tabs ?? []).map((position) => ({ type: TabStopType.LEFT, position })),
    indent: o.indent,
    keepNext: o.keepNext,
    pageBreakBefore: o.pageBreakBefore,
    border: o.border ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000", space: 1 } } : undefined,
  });

/** "Nhãn: giá trị" — giá trị đi ngay sau nhãn, không có dấu chấm đệm. */
const lab = (label: string, value: string) => [run(label), ...(value ? [run(` ${value}`)] : [])];
const tab = () => run("\t");

const thin = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const borders = { top: thin, bottom: thin, left: thin, right: thin };

function table(widthsPt: number[], head: string[][], rows: string[][], o: { minRow: number; emptyRow: boolean; center?: number[] }) {
  const w = widthsPt.map(tw);
  const total = w.reduce((a, b) => a + b, 0);
  const center = new Set(o.center ?? [0]);
  const cell = (lines: string[], i: number, bold: boolean, isHead: boolean) =>
    new TableCell({
      borders,
      width: { size: w[i], type: WidthType.DXA },
      verticalAlign: VerticalAlign.TOP,
      margins: { left: 108, right: 108, top: 0, bottom: 0 },
      children: (lines.length ? lines : [""]).map(
        (ln, k, arr) =>
          new Paragraph({
            alignment: isHead || center.has(i) ? AlignmentType.CENTER : AlignmentType.LEFT,
            spacing: { before: k === 0 ? (isHead ? 130 : 70) : 0, after: k === arr.length - 1 && !isHead ? 60 : 0, line: 276 },
            children: [run(ln, { bold })],
          }),
      ),
    });
  const header = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: head.map((h, i) => cell(h, i, true, true)),
  });
  const data = rows.length ? rows : o.emptyRow ? [head.map(() => "")] : [];
  return new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: w,
    indent: { size: -108, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      header,
      ...data.map(
        (r) =>
          new TableRow({
            cantSplit: true,
            height: { value: tw(o.minRow), rule: HeightRule.ATLEAST },
            children: r.map((c, i) => cell(c ? [c] : [], i, false, false)),
          }),
      ),
    ],
  });
}

const byLevel = (ds: Degree[], level: Degree["level"]) =>
  ds.filter((d) => d.level === level).sort((a, b) => b.year.localeCompare(a.year));

export interface ExportOptions {
  books: boolean;
  awards: boolean;
  /** Cơ quan chủ quản (Bộ/ngành) của trường, in ở đầu lý lịch. */
  ministry: string;
}

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };

export async function buildCvDocx(p: Profile, opt: ExportOptions): Promise<Buffer> {
  const b = p.basic;
  const hi = highestQualification(p);
  const degs = [...p.degrees].sort((a, c) => DEGREE_RANK[c.level] - DEGREE_RANK[a.level]);
  const top = degs[0];
  const now = new Date();
  const dateLine = (dots: string) => `${dots}, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;
  const kids: (Paragraph | Table)[] = [];

  // ---- Đầu trang 1: cột trái = cơ quan chủ quản + tên cơ sở đào tạo (từ cơ quan công tác); cột phải = quốc hiệu ----
  const hp = (text: string, o: { bold?: boolean; italics?: boolean } = {}) =>
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0, line: 300 }, children: [run(text, { ...o, size: SZ13 })] });
  const hcell = (w: number, children: Paragraph[]) =>
    new TableCell({ borders: noBorders, width: { size: tw(w), type: WidthType.DXA }, margins: { left: 0, right: 0, top: 0, bottom: 0 }, children });
  kids.push(
    new Table({
      width: { size: tw(466.3), type: WidthType.DXA },
      columnWidths: [tw(210), tw(256.3)],
      layout: TableLayoutType.FIXED,
      rows: [
        new TableRow({
          children: [
            hcell(210, [
              ...(opt.ministry.trim() ? [hp(opt.ministry.trim().toUpperCase(), { bold: true })] : []),
              hp((b.workUnit || "").trim().toUpperCase(), { bold: true }),
            ]),
            hcell(256.3, [
              hp("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { bold: true }),
              hp("Độc lập - Tự do - Hạnh phúc", { bold: true }),
              hp("————————————", { bold: true }),
              hp(dateLine("……."), { italics: true }),
            ]),
          ],
        }),
      ],
    }),
    para([run("", { size: 4 })], { border: true, indent: { left: -tw(35.2), right: -tw(28.4) }, before: 120, after: 240 }),
    para([run("LÝ LỊCH KHOA HỌC", { bold: true })], { align: AlignmentType.CENTER, after: 360 }),
  );

  // ---- I. Lý lịch sơ lược ----
  const row2 = (l: [string, string], r: [string, string], at = 332) =>
    para([...lab(l[0], l[1]), tab(), ...lab(r[0], r[1])], { tabs: [TAB(at)] });
  const row1 = (label: string, value: string) => para(lab(label, value));
  kids.push(
    para([run("I. LÝ LỊCH SƠ LƯỢC", { bold: true })]),
    row2(["Họ và tên:", b.fullName], ["Giới tính:", b.gender]),
    row2(["Ngày, tháng, năm sinh:", dmy(b.birthDate)], ["Nơi sinh:", b.birthPlace]),
    row2(["Quê quán:", b.hometown], ["Dân tộc:", b.ethnicity]),
    row2(["Học vị cao nhất:", top ? hi.label : ""], ["Năm, nước nhận học vị:", top ? [top.year, top.country].filter(Boolean).join(", ") : ""]),
    row2(["Chức danh khoa học cao nhất:", b.academicTitle], ["Năm bổ nhiệm:", b.academicTitleYear]),
    row1("Chức vụ (hiện tại hoặc trước khi nghỉ hưu):", b.position),
    row1("Đơn vị công tác (hiện tại hoặc trước khi nghỉ hưu):", [b.department, b.faculty, b.workUnit].filter(Boolean).join(", ")),
    row1("Chỗ ở riêng hoặc địa chỉ liên lạc:", b.address),
    para([...lab("Điện thoại liên hệ: CQ:", b.phoneOffice), tab(), ...lab("NR:", b.phoneHome), tab(), ...lab("DĐ:", b.phoneMobile)], {
      tabs: [TAB(283), TAB(407)],
    }),
    row2(["Fax:", b.fax], ["Email:", b.email]),
  );

  // ---- II. Quá trình đào tạo ----
  const numbered = (no: string, title: string) => para([run(`${no}\t${title}`, { bold: true })], { tabs: [tw(17.8)] });
  const dash = (label: string, value: string) => para([run("-\t"), ...lab(label, value)], { tabs: [tw(17.8)] });
  const unis = byLevel(p.degrees, "dai-hoc");
  const u1 = unis[0];
  const u2 = unis[1];
  kids.push(
    para([run("II. QUÁ TRÌNH ĐÀO TẠO", { bold: true })]),
    numbered("1.", "Đại học:"),
    row1("Hệ đào tạo:", u1?.system ?? ""),
    row1("Nơi đào tạo:", u1?.institution ?? ""),
    row1("Ngành học:", u1?.major ?? ""),
    row2(["Nước đào tạo:", u1?.country ?? ""], ["Năm tốt nghiệp:", u1?.year ?? ""]),
    row2(["Bằng đại học 2:", u2 ? [u2.major, u2.institution].filter(Boolean).join(" - ") : ""], ["Năm tốt nghiệp:", u2?.year ?? ""]),
    ...unis.slice(2).map((u, i) => row2([`Bằng đại học ${i + 3}:`, [u.major, u.institution].filter(Boolean).join(" - ")], ["Năm tốt nghiệp:", u.year])),
    numbered("2.", "Sau đại học"),
  );
  const post = (lv: "thac-si" | "tien-si", majorLabel: string, thesisLabel: string) => {
    const list = byLevel(p.degrees, lv);
    for (const x of list.length ? list : [undefined]) {
      kids.push(
        dash(majorLabel, x?.major ?? ""),
        row2(["Năm cấp bằng:", x?.year ?? ""], ["Nơi đào tạo:", x ? [x.institution, x.country && x.country !== "Việt Nam" ? x.country : ""].filter(Boolean).join(", ") : ""], 295),
        dash(thesisLabel, x?.thesis ?? ""),
      );
    }
  };
  post("thac-si", "Thạc sĩ ngành/chuyên ngành:", "Tên luận văn:");
  post("tien-si", "Tiến sĩ chuyên ngành:", "Tên luận án:");
  (p.languages.length ? p.languages : [undefined]).forEach((l, i) => {
    kids.push(
      para(
        [
          ...(i === 0 ? [run("3. Ngoại ngữ :", { bold: true })] : []),
          tab(),
          run(`${i + 1}.${l ? ` ${l.language}` : ""}`),
          tab(),
          ...lab("Mức độ sử dụng:", l ? [l.level, l.note].filter(Boolean).join(" - ") : ""),
        ],
        { tabs: [TAB(177), TAB(333)] },
      ),
    );
  });

  // ---- III. Quá trình công tác (trang mới như mẫu) ----
  kids.push(
    para([run("III. QUÁ TRÌNH CÔNG TÁC CHUYÊN", { bold: true }), tab(), run("MÔN", { bold: true })], { tabs: [TAB(315.8)], pageBreakBefore: true, after: 160, keepNext: true }),
    table(
      [127, 162, 177.7],
      [["Thời gian"], ["Đơn vị công tác"], ["Công việc đảm nhiệm"]],
      [...p.work]
        .sort((a, c) => c.from.localeCompare(a.from))
        .map((w) => [`${my(w.from)} - ${w.to ? my(w.to) : "nay"}`, w.unit, [w.role, w.desc].filter(Boolean).join(" - ")]),
      { minRow: 20.4, emptyRow: true, center: [] },
    ),
  );

  // ---- IV. Nghiên cứu khoa học ----
  const tabbed = (no: string, text: string, after = 160) =>
    para([run(`${no}\t${text}`)], { tabs: [tw(17.8)], after, before: 0, keepNext: true });
  kids.push(
    para([run("IV. QUÁ TRÌNH NGHIÊN CỨU KHOA HỌC", { bold: true })], { before: 560, after: 130, keepNext: true }),
    tabbed("1.", "Các đề tài nghiên cứu khoa học đã và đang tham gia (thuộc danh mục Hội đồng Chức danh giáo sư nhà nước quy định):"),
    table(
      [33.7, 149, 77.9, 99.2, 106.9],
      [["TT"], ["Tên đề tài nghiên cứu"], ["Năm bắt", "đầu/Năm", "hoàn thành"], ["Đề tài cấp (NN,", "Bộ, ngành,", "trường)"], ["Trách nhiệm", "tham gia trong đề", "tài"]],
      p.projects.map((x, i) => [String(i + 1), x.name, [x.startYear, x.endYear].filter(Boolean).join("/"), x.level, x.role]),
      { minRow: 24.1, emptyRow: true, center: [0] },
    ),
    para([run("2.	Các công trình khoa học đã công bố (thuộc danh mục Hội đồng Chức danh giáo sư nhà nước quy định): Tên công trình, năm công bố, nơi công bố.")], {
      tabs: [tw(17.8)],
      before: 280,
      after: 160,
      keepNext: true,
    }),
  );
  kids.push(
    table(
      [33.7, 192.3, 85.5, 155.2],
      [["TT"], ["Tên công trình"], ["Năm công bố"], ["Tên tạp chí"]],
      p.publications.filter((x) => x.kind !== "book").map((x, i) => [String(i + 1), x.title, x.year, x.venue]),
      { minRow: 20.4, emptyRow: false, center: [0, 2] },
    ),
  );

  // ---- V. (tuỳ chọn) ----
  if (opt.books || opt.awards) {
    kids.push(para([run("V. GIÁO TRÌNH, SÁCH VÀ GIẢI THƯỞNG", { bold: true })], { before: 560, after: 130, keepNext: true }));
    if (opt.books) {
      kids.push(
        tabbed("1.", "Sách, giáo trình đã xuất bản: Tên giáo trình/sách, năm xuất bản, nơi xuất bản."),
        table(
          [33.7, 192.3, 85.5, 155.2],
          [["TT"], ["Tên giáo trình/sách"], ["Năm xuất bản"], ["Nơi xuất bản"]],
          p.publications.filter((x) => x.kind === "book").map((x, i) => [String(i + 1), x.title, x.year, x.venue]),
          { minRow: 20.4, emptyRow: false, center: [0, 2] },
        ),
      );
    }
    if (opt.awards) {
      kids.push(
        para([run(`${opt.books ? "2" : "1"}.\tGiải thưởng khoa học và công nghệ, chuyển giao công nghệ:`)], { tabs: [tw(17.8)], before: 280, after: 160, keepNext: true }),
        table(
          [33.7, 149, 128.8, 48.3, 106.9],
          [["TT"], ["Tên giải thưởng/công nghệ"], ["Nơi cấp/áp dụng"], ["Năm"], ["Nội dung"]],
          p.awards.map((a, i) => [String(i + 1), `${a.name} (${AWARD_KINDS[a.kind]})`, a.issuer, a.year, a.content]),
          { minRow: 20.4, emptyRow: false, center: [0, 3] },
        ),
      );
    }
  }

  // ---- Ký tên ----
  kids.push(
    para([tab(), run(dateLine("………."), { italics: true })], { tabs: [TAB(310.6)], before: 480, after: 100, keepNext: true }),
    para([run("Xác nhận của cơ quan", { bold: true }), tab(), run("Người khai kí tên", { bold: true })], { tabs: [TAB(353.6)], after: 100, keepNext: true }),
    para([tab(), run("(Ghi rõ chức danh, học vị)", { italics: true })], { tabs: [TAB(334.4)], after: 0 }),
  );

  const doc = new Document({
    creator: "Hồ sơ khoa học",
    title: `Lý lịch khoa học - ${b.fullName}`,
    styles: { default: { document: { run: { font: FONT, size: SZ } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1290, bottom: 1000, left: tw(79.2), right: tw(49.4), header: 600, footer: 400 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ children: [PageNumber.CURRENT], font: "Courier New", size: SZ13 })],
              }),
            ],
          }),
        },
        footers: { default: new Footer({ children: [new Paragraph({ children: [] })] }) },
        children: kids,
      },
    ],
  });
  return Packer.toBuffer(doc);
}
