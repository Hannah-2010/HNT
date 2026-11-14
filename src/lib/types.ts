/**
 * Vai trò:
 *  - user: giảng viên (chỉ hồ sơ của mình)
 *  - manager: quản lý đơn vị (trưởng khoa/bộ môn) — chỉ thấy giảng viên trong `scope`, KHÔNG thấy thông tin cá nhân nhạy cảm
 *  - admin: admin của trường (toàn trường; xem thông tin nhạy cảm đều được ghi nhật ký)
 *  - developer: nhà phát triển/vận hành hệ thống — KHÔNG có danh sách hay hồ sơ giảng viên nào (chỉ cấu hình, SJR, số liệu tổng)
 */
export type Role = "user" | "manager" | "admin" | "developer";

/** Phạm vi quản lý của `manager`: một khoa, tuỳ chọn thu hẹp xuống một bộ môn. */
export interface Scope {
  faculty: string;
  department?: string;
}
export type Status = "pending" | "approved" | "rejected" | "locked";

export interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
  role: Role;
  status: Status;
  faculty?: string;
  /** Chỉ có với role "manager". */
  scope?: Scope;
  /** Chỉ role "developer": các trường đang cho phép hỗ trợ kỹ thuật (gán lúc chạy từ cài đặt trường, KHÔNG lưu vào DB). */
  supportSchools?: string[];
  /** Trường của tài khoản (xem lib/schools.ts). Thiếu = trường mặc định. */
  schoolId?: string;
  createdAt: string;
}

/**
 * Cấu hình RIÊNG của từng trường, do admin trường chỉnh trong "Cài đặt trường" (ghi đè mặc định trong lib/schools.ts).
 * Thiếu trường nào thì dùng mặc định trong code.
 */
export interface SchoolSettings {
  /** Danh sách khoa (ghi đè `School.faculties`). */
  faculties?: string[];
  /** Danh sách bộ môn chuẩn của từng khoa: khoa → bộ môn. Khoa chưa có danh sách thì bộ môn nhập tự do. */
  departments?: Record<string, string[]>;
  /** Cơ quan chủ quản in đầu lý lịch (ghi đè `School.ministry`); "" = không có. */
  ministry?: string;
  /** Hỗ trợ kỹ thuật tạm thời: nhà phát triển được xem hồ sơ (đã ẩn thông tin cá nhân) đến thời điểm này (ISO). */
  supportUntil?: string;
  /** Email admin đã cấp quyền hỗ trợ. */
  supportBy?: string;
  updatedAt?: string;
}

export type DegreeLevel = "dai-hoc" | "thac-si" | "tien-si";
export type AcademicTitle = "" | "Phó giáo sư" | "Giáo sư";

export interface Basic {
  fullName: string;
  gender: "Nam" | "Nữ";
  birthDate: string;
  birthPlace: string;
  hometown: string;
  ethnicity: string;
  academicTitle: AcademicTitle;
  academicTitleYear: string;
  academicTitleMajor: string;
  position: string;
  workUnit: string;
  faculty: string;
  department: string;
  address: string;
  addressMapUrl: string;
  phoneOffice: string;
  phoneHome: string;
  phoneMobile: string;
  fax: string;
  email: string;
  citizenId: string;
  citizenIssuedDate: string;
  citizenIssuedPlace: string;
}

export interface Degree {
  id: string;
  level: DegreeLevel;
  system: string; // hệ đào tạo (chính quy, vừa làm vừa học...)
  major: string;
  institution: string;
  country: string;
  year: string;
  thesis: string; // khóa luận / luận văn / luận án
}

export interface Language {
  id: string;
  language: string;
  level: string;
  note: string;
}

export interface WorkItem {
  id: string;
  from: string;
  to: string; // "" = hiện nay
  unit: string;
  role: string;
  desc: string;
}

export interface Project {
  id: string;
  name: string;
  startYear: string;
  endYear: string;
  level: string;
  role: string;
  rank: string;
  budget: string;
  budgetUnit: string;
}

export type PubKind = "journal" | "conference" | "book";
export type VerifyState = "" | "verified" | "not_found";

export interface Publication {
  id: string;
  kind: PubKind;
  form: string; // hình thức công bố
  title: string;
  authors: string;
  venue: string; // tạp chí / địa điểm hội thảo / nhà xuất bản
  issn: string;
  doi: string;
  year: string;
  month: string;
  note: string;
  verify: VerifyState;
  verifyUrl: string;
  /** Liên kết bài báo (khi không có DOI). */
  url?: string;
  /** File PDF đính kèm đã lưu trên hệ thống. */
  fileId?: string;
  fileName?: string;
  /** Xếp hạng tạp chí theo SCImago SJR (Q1–Q4) và lĩnh vực/năm dùng để xác định. */
  quartile?: Quartile;
  quartileField?: string;
  quartileYear?: string;
  quartileSource?: "scimago" | "manual";
}

export type Quartile = "" | "Q1" | "Q2" | "Q3" | "Q4";

export interface AuditEntry {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  target?: string;
  detail?: string;
  /** Trường liên quan (với thao tác của developer trên dữ liệu của trường khác). Thiếu = trường của người thực hiện. */
  schoolId?: string;
  at: string;
}

export interface Award {
  id: string;
  kind: "kh-cn" | "chuyen-giao";
  name: string;
  issuer: string; // nơi cấp / nơi áp dụng
  year: string;
  content: string;
}

export interface Subject {
  id: string;
  major: string;
  name: string;
  desc: string;
}

export interface Extra {
  visiting: boolean;
  visitingFields: string[];
  consulting: boolean;
  research: boolean;
  researchDirections: string[];
  council: boolean;
  mentor: boolean;
}

/** Hồ sơ trực tuyến: chỉ hiện trên web và trang admin, KHÔNG xuất ra lý lịch (.docx/PDF). */
export interface OnlineProfile {
  orcid: string;
  scholar: string;
  website: string;
  linkedin: string;
  researchgate: string;
  github: string;
  facebook: string;
  bio: string;
  others: { id: string; label: string; url: string }[];
}

export interface Profile {
  basic: Basic;
  online: OnlineProfile;
  degrees: Degree[];
  languages: Language[];
  work: WorkItem[];
  projects: Project[];
  publications: Publication[];
  awards: Award[];
  subjects: Subject[];
  extra: Extra;
  updatedAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}
