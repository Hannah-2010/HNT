export const FACULTIES = [
  "Khoa Công nghệ Thông tin",
  "Khoa Cơ khí Chế tạo máy",
  "Khoa Cơ khí Động lực",
  "Khoa Điện – Điện tử",
  "Khoa Công nghệ Hóa học và Thực phẩm",
  "Khoa Xây dựng",
  "Khoa Kinh tế",
  "Khoa Ngoại ngữ",
  "Khoa Khoa học Ứng dụng",
  "Khoa In và Truyền thông",
  "Khoa Thời trang và Du lịch",
  "Khoa Lý luận Chính trị",
  "Khoa Đào tạo Chất lượng cao",
  "Khoa Giáo dục Quốc phòng",
];

// Sắp xếp theo dân số giảm dần (Tổng điều tra 2019)
export const ETHNICITIES = [
  "Kinh", "Tày", "Thái", "Mường", "Khmer", "Hoa", "Nùng", "H'Mông", "Dao", "Gia Rai",
  "Ê Đê", "Ba Na", "Sán Chay", "Chăm", "Cơ Ho", "Xơ Đăng", "Sán Dìu", "Hrê", "Ra Glai",
  "Mnông", "Thổ", "Xtiêng", "Khơ Mú", "Bru - Vân Kiều", "Cơ Tu", "Giáy", "Tà Ôi", "Mạ",
  "Giẻ Triêng", "Co", "Chơ Ro", "Xinh Mun", "Hà Nhì", "Chu Ru", "Lào", "La Chí", "La Ha",
  "Phù Lá", "La Hủ", "Lự", "Lô Lô", "Chứt", "Mảng", "Pà Thẻn", "Co Lao", "Cống", "Bố Y",
  "Si La", "Pu Péo", "Brâu", "Ơ Đu", "Rơ Măm", "Ngái", "Khác",
];

export const PROVINCES = [
  "An Giang", "Bà Rịa - Vũng Tàu", "Bắc Giang", "Bắc Kạn", "Bạc Liêu", "Bắc Ninh", "Bến Tre",
  "Bình Định", "Bình Dương", "Bình Phước", "Bình Thuận", "Cà Mau", "Cần Thơ", "Cao Bằng",
  "Đà Nẵng", "Đắk Lắk", "Đắk Nông", "Điện Biên", "Đồng Nai", "Đồng Tháp", "Gia Lai", "Hà Giang",
  "Hà Nam", "Hà Nội", "Hà Tĩnh", "Hải Dương", "Hải Phòng", "Hậu Giang", "Hòa Bình", "Hưng Yên",
  "Khánh Hòa", "Kiên Giang", "Kon Tum", "Lai Châu", "Lâm Đồng", "Lạng Sơn", "Lào Cai", "Long An",
  "Nam Định", "Nghệ An", "Ninh Bình", "Ninh Thuận", "Phú Thọ", "Phú Yên", "Quảng Bình",
  "Quảng Nam", "Quảng Ngãi", "Quảng Ninh", "Quảng Trị", "Sóc Trăng", "Sơn La", "Tây Ninh",
  "Thái Bình", "Thái Nguyên", "Thanh Hóa", "Thừa Thiên Huế", "Tiền Giang", "TP. Hồ Chí Minh",
  "Trà Vinh", "Tuyên Quang", "Vĩnh Long", "Vĩnh Phúc", "Yên Bái",
];

export const COUNTRIES = [
  "Việt Nam", "Hoa Kỳ", "Anh", "Pháp", "Đức", "Úc", "Canada", "Nhật Bản", "Hàn Quốc",
  "Singapore", "Nga", "Trung Quốc", "Đài Loan", "Thái Lan", "Malaysia", "Hà Lan", "Bỉ",
  "Thụy Sĩ", "Thụy Điển", "Phần Lan", "Đan Mạch", "Ý", "Tây Ban Nha", "New Zealand",
  "Ba Lan", "Séc", "Hungary", "Ấn Độ", "Khác",
];

export const LANGUAGES = [
  "Tiếng Anh", "Tiếng Pháp", "Tiếng Đức", "Tiếng Nga", "Tiếng Nhật", "Tiếng Hàn",
  "Tiếng Trung", "Tiếng Tây Ban Nha", "Khác",
];

export const LANGUAGE_LEVELS = [
  "Bản ngữ", "Thành thạo (C1–C2)", "Khá (B1–B2)", "Cơ bản (A1–A2)",
];

export const SYSTEMS = ["Chính quy", "Vừa làm vừa học", "Từ xa", "Liên thông", "Chất lượng cao", "Khác"];

export const PROJECT_LEVELS = [
  "Cấp Nhà nước", "Cấp Bộ", "Cấp ngành", "Cấp Đại học Quốc gia", "Cấp Tỉnh/Thành phố",
  "Cấp Trường", "Cơ sở / Doanh nghiệp",
];
export const PROJECT_ROLES = ["Chủ nhiệm", "Thư ký", "Thành viên chính", "Thành viên"];
export const PROJECT_RANKS = ["Xuất sắc", "Tốt", "Khá", "Đạt", "Không đạt", "Chưa nghiệm thu"];
export const BUDGET_UNITS = ["triệu VND", "tỷ VND", "nghìn VND", "USD"];

export const PUB_FORMS = {
  journal: ["Tạp chí quốc tế (ISI/Scopus)", "Tạp chí quốc tế khác", "Tạp chí trong nước"],
  conference: ["Hội thảo quốc tế", "Hội thảo trong nước", "Seminar"],
  book: ["Giáo trình", "Sách chuyên khảo", "Sách tham khảo"],
} as const;

export const AWARD_KINDS = {
  "kh-cn": "Giải thưởng Khoa học và Công nghệ",
  "chuyen-giao": "Chuyển giao công nghệ",
} as const;

export const WORK_ROLES = [
  "Giảng viên", "Giảng viên chính", "Giảng viên cao cấp", "Trợ giảng", "Nghiên cứu viên",
  "Trưởng bộ môn", "Phó trưởng khoa", "Trưởng khoa", "Chuyên viên", "Khác",
];

export const POSITIONS = [
  "Giảng viên", "Giảng viên chính", "Giảng viên cao cấp", "Trưởng bộ môn", "Phó trưởng khoa",
  "Trưởng khoa", "Trưởng phòng", "Phó hiệu trưởng", "Hiệu trưởng", "Nghiên cứu viên", "Khác",
];

export const TEACHING_FIELDS = [
  "Công nghệ thông tin", "Cơ khí", "Điện – Điện tử", "Tự động hóa", "Xây dựng", "Kinh tế – Quản trị",
  "Hóa học – Thực phẩm", "Ngoại ngữ", "Khoa học cơ bản", "In – Truyền thông", "Thời trang – Du lịch",
  "Giáo dục nghề nghiệp",
];

/** Năm từ hiện tại trở về 1950 (không cho chọn năm tương lai). */
export const YEARS: string[] = Array.from(
  { length: new Date().getFullYear() + 1 - 1950 },
  (_, i) => String(new Date().getFullYear() - i),
);

/** Giá trị đặc biệt trong danh sách: cho người dùng tự nhập. */
export const OTHER = "Khác";
export const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1));
