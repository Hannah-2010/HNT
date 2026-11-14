// Tạo hồ sơ đầy đủ dữ liệu (giá trị dài, nhiều dòng bảng) và tải PDF xuất ra để kiểm tra bố cục. Cần app đang chạy.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:3000";
const outDir = process.argv[3] ?? ".";
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
await page.goto(`${base}/login`);
await page.fill('input[name="name"]', "Nguyễn Thị Phương Thảo");
await page.fill('input[name="email"]', "phuongthao@hcmute.edu.vn");
await page.click('button:has-text("Vào bằng tài khoản thử")');
await page.waitForLoadState("networkidle");
const cur = (await (await page.request.get(`${base}/api/profile`)).json()).profile;
let n = 0;
const id = () => `r${++n}`;
const profile = {
  ...cur,
  basic: {
    ...cur.basic, fullName: "Nguyễn Thị Phương Thảo", gender: "Nữ", birthDate: "1985-03-27", birthPlace: "Thừa Thiên Huế",
    hometown: "Bà Rịa - Vũng Tàu", ethnicity: "Kinh", academicTitle: "Phó giáo sư", academicTitleYear: "2022",
    position: "Trưởng bộ môn", faculty: "Khoa Công nghệ Thông tin", department: "Bộ môn Công nghệ Phần mềm",
    workUnit: "Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh", address: "Số 12/3 Đường Nguyễn Văn Bảo, Phường 4, Quận Gò Vấp, TP. Hồ Chí Minh, Việt Nam",
    phoneOffice: "0283896111", phoneHome: "0283722222", phoneMobile: "0903123456", fax: "0283897333",
    email: "phuongthao@hcmute.edu.vn", citizenId: "079185001234", citizenIssuedDate: "2021-05-10", citizenIssuedPlace: "TP. Hồ Chí Minh",
  },
  degrees: [
    { id: id(), level: "dai-hoc", system: "Chính quy", major: "Công nghệ thông tin", institution: "Đại học Bách khoa TP.HCM", country: "Việt Nam", year: "2007", thesis: "Hệ thống quản lý thư viện" },
    { id: id(), level: "dai-hoc", system: "Vừa làm vừa học", major: "Tiếng Anh thương mại", institution: "Đại học Mở TP.HCM", country: "Việt Nam", year: "2011", thesis: "" },
    { id: id(), level: "thac-si", system: "Chính quy", major: "Khoa học máy tính", institution: "Đại học Quốc gia TP.HCM", country: "Việt Nam", year: "2010", thesis: "Khai phá dữ liệu văn bản tiếng Việt" },
    { id: id(), level: "tien-si", system: "Chính quy", major: "Kỹ thuật phần mềm", institution: "Đại học Quốc gia Singapore", country: "Singapore", year: "2018", thesis: "Mô hình học sâu cho phân tích mã nguồn và dự đoán lỗi phần mềm trong các hệ thống quy mô lớn" },
  ],
  languages: [
    { id: id(), language: "Tiếng Anh", level: "Thành thạo (C1–C2)", note: "IELTS 7.5" },
    { id: id(), language: "Tiếng Nhật", level: "Cơ bản (A1–A2)", note: "" },
  ],
  work: [
    { id: id(), from: "2008-09-01", to: "2012-08-31", unit: "Công ty Phần mềm FPT", role: "Kỹ sư phần mềm", desc: "Phát triển hệ thống ERP" },
    { id: id(), from: "2012-09-01", to: "2018-06-30", unit: "Đại học Quốc gia Singapore", role: "Nghiên cứu sinh", desc: "" },
    { id: id(), from: "2018-09-01", to: "", unit: "Trường Đại học Công nghệ Kỹ thuật TP.HCM", role: "Giảng viên chính, Trưởng bộ môn", desc: "Giảng dạy và nghiên cứu về kỹ thuật phần mềm" },
  ],
  projects: [
    { id: id(), name: "Nghiên cứu mô hình học sâu dự đoán lỗi phần mềm", startYear: "2019", endYear: "2021", level: "Cấp Bộ", role: "Chủ nhiệm", rank: "Tốt", budget: "450", budgetUnit: "triệu VND" },
    { id: id(), name: "Hệ thống gợi ý tài liệu học thuật cho sinh viên", startYear: "2022", endYear: "2023", level: "Cấp Trường", role: "Thành viên chính", rank: "Khá", budget: "60", budgetUnit: "triệu VND" },
    { id: id(), name: "Ứng dụng AI trong giáo dục kỹ thuật và hướng nghiệp", startYear: "2024", endYear: "", level: "Cấp Nhà nước", role: "Thành viên", rank: "Chưa nghiệm thu", budget: "", budgetUnit: "triệu VND" },
  ],
  publications: [
    ...Array.from({ length: 8 }, (_, i) => ({
      id: id(), kind: "journal", form: "Tạp chí quốc tế (ISI/Scopus)", title: `Deep learning approaches for software defect prediction: study ${i + 1} on large-scale open-source repositories and industrial systems`,
      authors: "Nguyen T. P. Thao", venue: i % 2 ? "IEEE Transactions on Software Engineering" : "Journal of Systems and Software", issn: "0098-5589", doi: "", year: String(2019 + (i % 6)), month: String((i % 12) + 1), note: "", verify: "", verifyUrl: "",
    })),
    { id: id(), kind: "book", form: "Giáo trình", title: "Nhập môn Kỹ thuật phần mềm", authors: "", venue: "NXB Đại học Quốc gia TP.HCM", issn: "", doi: "", year: "2021", month: "", note: "", verify: "", verifyUrl: "" },
  ],
  awards: [
    { id: id(), kind: "kh-cn", name: "Giải thưởng Nghiên cứu khoa học xuất sắc", issuer: "Bộ Giáo dục và Đào tạo", year: "2022", content: "Giải Nhì" },
  ],
};
const r = await page.request.put(`${base}/api/profile`, { data: profile });
if (!r.ok()) throw new Error("PUT profile " + r.status() + " " + (await r.text()));
for (const [name, qs] of [["rich", "format=pdf"], ["rich-ext", "format=pdf&books=1&awards=1"]]) {
  const res = await page.request.get(`${base}/api/export?${qs}`);
  writeFileSync(`${outDir}/${name}.pdf`, await res.body());
  console.log(name, res.status());
}
await browser.close();
