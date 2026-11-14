import type { DB } from "./db";
import { emptyProfile } from "./rules";
import type { DegreeLevel, Profile, User } from "./types";

/** Dữ liệu minh hoạ (chỉ dùng khi SEED_DEMO=1). Toàn bộ là người giả định. */
const people: {
  name: string;
  faculty: string;
  title?: Profile["basic"]["academicTitle"];
  degree: DegreeLevel;
  dir: string[];
  papers: [string, string, string][];
  flags?: Partial<Profile["extra"]>;
  status?: User["status"];
}[] = [
  {
    name: "Nguyễn Minh Khoa",
    faculty: "Khoa Công nghệ Thông tin",
    title: "Phó giáo sư",
    degree: "tien-si",
    dir: ["Học máy", "Xử lý ngôn ngữ tự nhiên", "Học sâu"],
    papers: [
      ["Phân loại văn bản tiếng Việt bằng mô hình Transformer", "2024", "3"],
      ["Tối ưu hoá mô hình ngôn ngữ nhỏ cho thiết bị biên", "2025", "5"],
    ],
    flags: { research: true, council: true, mentor: true, visiting: true, visitingFields: ["Công nghệ thông tin"] },
  },
  {
    name: "Trần Thu Hà",
    faculty: "Khoa Công nghệ Thông tin",
    degree: "tien-si",
    dir: ["Học sâu", "Thị giác máy tính"],
    papers: [["Nhận dạng chữ viết tay tiếng Việt bằng mạng tích chập", "2024", "9"]],
    flags: { research: true, consulting: true, mentor: true },
  },
  {
    name: "Lê Quốc Bảo",
    faculty: "Khoa Cơ khí Chế tạo máy",
    degree: "thac-si",
    dir: ["Robot công nghiệp", "Tự động hóa"],
    papers: [["Thiết kế tay máy 6 bậc tự do cho dây chuyền lắp ráp", "2025", "2"]],
    flags: { research: true, visiting: true, visitingFields: ["Cơ khí", "Tự động hóa"] },
  },
  {
    name: "Phạm Ngọc Lan",
    faculty: "Khoa Điện – Điện tử",
    degree: "tien-si",
    dir: ["Năng lượng tái tạo", "Lưới điện thông minh"],
    papers: [["Điều khiển tối ưu hệ thống điện mặt trời hòa lưới", "2023", "11"]],
    flags: { consulting: true, council: true, mentor: true, research: true },
  },
  {
    name: "Võ Thanh Tùng",
    faculty: "Khoa Kinh tế",
    degree: "thac-si",
    dir: ["Chuyển đổi số doanh nghiệp"],
    papers: [],
    status: "pending",
  },
];

export function seedDemo(): DB {
  const db: DB = { users: [], profiles: {}, notifications: [], audit: [], settings: {} };
  people.forEach((p, i) => {
    const id = `demo${i + 1}`;
    const email = `giangvien${i + 1}@demo.hcmute.edu.vn`;
    db.users.push({
      id,
      email,
      name: p.name,
      role: "user",
      status: p.status ?? "approved",
      faculty: p.faculty,
      createdAt: new Date(Date.now() - (i + 1) * 86400000 * 9).toISOString(),
    });
    const prof = emptyProfile(p.name, email);
    prof.basic.faculty = p.faculty;
    prof.basic.academicTitle = p.title ?? "";
    prof.basic.academicTitleYear = p.title ? "2022" : "";
    prof.basic.position = "Giảng viên";
    prof.degrees = [
      {
        id: `${id}-d`,
        level: p.degree,
        system: "Chính quy",
        major: "Chuyên ngành " + p.faculty.replace("Khoa ", ""),
        institution: "Đại học Bách khoa TP.HCM",
        country: "Việt Nam",
        year: p.degree === "tien-si" ? "2018" : "2015",
        thesis: "Đề tài nghiên cứu mẫu",
      },
    ];
    prof.extra = {
      ...prof.extra,
      ...p.flags,
      researchDirections: p.dir,
    };
    prof.publications = p.papers.map(([title, year, month], k) => ({
      id: `${id}-p${k}`,
      kind: "journal" as const,
      form: "Tạp chí trong nước",
      title,
      authors: p.name,
      venue: "Tạp chí Khoa học Giáo dục Kỹ thuật",
      issn: "1859-1272",
      doi: "",
      year,
      month,
      note: "",
      verify: "",
      verifyUrl: "",
    }));
    db.profiles[id] = prof;
  });
  return db;
}
