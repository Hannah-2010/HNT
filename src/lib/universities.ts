/**
 * Danh bạ cơ sở giáo dục đại học Việt Nam → cơ quan chủ quản (Bộ/ngành) để điền ô "BỘ, NGÀNH" ở đầu lý lịch (Phụ lục III).
 *
 * Nguồn: danh sách trên Wikipedia tiếng Việt "Danh sách trường đại học, học viện và cao đẳng tại Việt Nam" đối chiếu với
 * số liệu báo chí (Bộ GD&ĐT 41 cơ sở, Quốc phòng 19, VHTTDL 13, Y tế 11, Công Thương 10, Xây dựng 8, NN&MT 6, Công an 6, Tài chính 4),
 * tra cứu tháng 10/2026, theo tên Bộ sau cơ cấu lại năm 2025. CẦN nhà trường/người quản trị xác nhận trước khi dùng chính thức.
 *
 * Quy ước giá trị cơ quan chủ quản:
 *  - Trường công lập thuộc Bộ/ngành: tên Bộ/ngành (viết hoa). Trường thành viên Đại học Quốc gia/vùng: tên đại học đó.
 *  - Trường thuộc tỉnh/thành: "ỦY BAN NHÂN DÂN …" theo đơn vị hành chính sau sáp nhập 2025 (34 tỉnh/thành).
 *  - Trường tư thục, tôn giáo, nước ngoài: chuỗi rỗng (mẫu ghi "nếu có" nên để trống, không in dòng này).
 *
 * Không dùng `server-only` vì được dùng cả ở trình duyệt (gợi ý cơ quan chủ quản ngay trong hồ sơ).
 */

const MOET = "BỘ GIÁO DỤC VÀ ĐÀO TẠO";
const NONE = "";

/** Mỗi dòng: "Tên đầy đủ" · "Tên đầy đủ|VIẾT TẮT" · "Tên đầy đủ|VIẾT TẮT|Tên cũ 1;Tên cũ 2" (VIẾT TẮT có thể để trống). */
const GROUPS: { agency: string; schools: string[] }[] = [
  {
    agency: MOET,
    schools: [
      "Đại học Bách khoa Hà Nội|HUST", "Đại học Kinh tế Quốc dân|NEU", "Đại học Kinh tế Thành phố Hồ Chí Minh|UEH",
      "Đại học Cần Thơ|CTU", "Học viện Quản lý giáo dục|NAEM", "Trường Đại học Hà Nội|HANU",
      "Trường Đại học Giao thông Vận tải|UTC", "Trường Đại học Mỏ – Địa chất|HUMG", "Trường Đại học Mở Hà Nội|HOU",
      "Trường Đại học Mỹ thuật Công nghiệp|UAD", "Trường Đại học Ngoại thương|FTU", "Trường Đại học Sư phạm Hà Nội|HNUE",
      "Trường Đại học Sư phạm Nghệ thuật Trung ương|NUAE", "Trường Đại học Sư phạm Thể dục Thể thao Hà Nội|HUPES",
      "Trường Đại học Thương mại|TMU", "Trường Đại học Xây dựng Hà Nội|HUCE", "Trường Đại học Sư phạm Hà Nội 2|HPU2",
      "Trường Đại học Luật Thành phố Hồ Chí Minh|ULAW", "Trường Đại học Mở Thành phố Hồ Chí Minh|HCMOU",
      "Trường Đại học Nông Lâm Thành phố Hồ Chí Minh|NLU", "Trường Đại học Công nghệ Kỹ thuật Thành phố Hồ Chí Minh|HCMUTE|Trường Đại học Sư phạm Kỹ thuật Thành phố Hồ Chí Minh",
      "Trường Đại học Sư phạm Thành phố Hồ Chí Minh|HCMUE", "Trường Đại học Sư phạm Thể dục Thể thao Thành phố Hồ Chí Minh|HCMUPES",
      "Trường Đại học Việt Đức|VGU", "Trường Đại học Đà Lạt|DLU", "Trường Đại học Đồng Tháp", "Trường Đại học Kiên Giang|KGU",
      "Trường Đại học Nha Trang|NTU-NT", "Trường Đại học Quy Nhơn|QNU", "Trường Đại học Công nghệ Kỹ thuật Hưng Yên|HYUTE|Trường Đại học Sư phạm Kỹ thuật Hưng Yên",
      "Trường Đại học Tây Bắc|UTB", "Trường Đại học Tây Nguyên|TTN", "Trường Đại học Vinh|VINHUNI",
      "Trường Đại học Công nghệ Kỹ thuật Vinh|VUTE", "Trường Đại học Sư phạm Kỹ thuật Nam Định|NUTE",
      "Trường Đại học Công nghệ Kỹ thuật Vĩnh Long|VLUTE",
    ],
  },
  {
    agency: "ĐẠI HỌC QUỐC GIA HÀ NỘI",
    schools: [
      "Đại học Quốc gia Hà Nội|VNU", "Trường Đại học Công nghệ, ĐHQGHN", "Trường Đại học Giáo dục, ĐHQGHN",
      "Trường Đại học Kinh tế, ĐHQGHN", "Trường Đại học Khoa học Tự nhiên, ĐHQGHN", "Trường Đại học Khoa học Xã hội và Nhân văn, ĐHQGHN",
      "Trường Đại học Ngoại ngữ, ĐHQGHN", "Trường Đại học Y Dược, ĐHQGHN", "Trường Đại học Việt Nhật, ĐHQGHN",
      "Trường Đại học Luật, ĐHQGHN",
    ],
  },
  {
    agency: "ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH",
    schools: [
      "Đại học Quốc gia Thành phố Hồ Chí Minh|VNUHCM", "Trường Đại học An Giang, ĐHQG-HCM", "Trường Đại học Bách khoa, ĐHQG-HCM",
      "Trường Đại học Công nghệ Thông tin, ĐHQG-HCM", "Trường Đại học Khoa học Tự nhiên, ĐHQG-HCM",
      "Trường Đại học Khoa học Xã hội và Nhân văn, ĐHQG-HCM", "Trường Đại học Kinh tế – Luật, ĐHQG-HCM",
      "Trường Đại học Quốc tế, ĐHQG-HCM", "Trường Đại học Khoa học Sức khỏe, ĐHQG-HCM",
    ],
  },
  {
    agency: "ĐẠI HỌC THÁI NGUYÊN",
    schools: [
      "Trường Đại học Công nghệ Thông tin và Truyền thông|ICTU", "Trường Đại học Khoa học, Đại học Thái Nguyên|TNUS",
      "Trường Đại học Kinh tế và Quản trị kinh doanh|TUEBA", "Trường Đại học Kỹ thuật Công nghiệp|TNUT",
      "Trường Đại học Nông Lâm, Đại học Thái Nguyên|TUAF", "Trường Đại học Sư phạm, Đại học Thái Nguyên|TNUE",
      "Trường Đại học Y Dược, Đại học Thái Nguyên|TUMP",
    ],
  },
  {
    agency: "ĐẠI HỌC HUẾ",
    schools: [
      "Trường Đại học Khoa học, Đại học Huế|HUSC", "Trường Đại học Kinh tế, Đại học Huế|HCE", "Trường Đại học Luật, Đại học Huế|HUL",
      "Trường Đại học Nghệ thuật, Đại học Huế|HUA", "Trường Đại học Ngoại ngữ, Đại học Huế|HUCFL",
      "Trường Đại học Nông Lâm, Đại học Huế|HUAF", "Trường Đại học Sư phạm, Đại học Huế|HUE-UED", "Trường Đại học Y Dược, Đại học Huế|HUEMPH",
    ],
  },
  {
    agency: "ĐẠI HỌC ĐÀ NẴNG",
    schools: [
      "Trường Đại học Bách khoa, Đại học Đà Nẵng|DUT", "Trường Đại học Kinh tế, Đại học Đà Nẵng|DUE",
      "Trường Đại học Sư phạm, Đại học Đà Nẵng|UED", "Trường Đại học Ngoại ngữ, Đại học Đà Nẵng|DNUFL",
      "Trường Đại học Sư phạm Kỹ thuật, Đại học Đà Nẵng|DNUTE", "Trường Đại học Công nghệ thông tin và Truyền thông Việt – Hàn|VKU",
    ],
  },
  {
    agency: "BỘ Y TẾ",
    schools: [
      "Trường Đại học Y Hà Nội|HMU", "Trường Đại học Dược Hà Nội|HUP", "Trường Đại học Y tế Công cộng|HUPH",
      "Học viện Y – Dược học cổ truyền Việt Nam|VUTM", "Đại học Y Dược Thành phố Hồ Chí Minh|YDS", "Trường Đại học Y Dược Hải Phòng|HPMU",
      "Trường Đại học Kỹ thuật Y tế Hải Dương|HMTU", "Trường Đại học Y Dược Thái Bình|TBUMP", "Trường Đại học Y Dược Cần Thơ|CTUMP",
      "Trường Đại học Điều dưỡng Nam Định|NDUN", "Trường Đại học Kỹ thuật Y Dược Đà Nẵng|DUMTP",
    ],
  },
  {
    agency: "BỘ VĂN HÓA, THỂ THAO VÀ DU LỊCH",
    schools: [
      "Học viện Âm nhạc Quốc gia Việt Nam|VNAM", "Học viện Múa Việt Nam|VNAD", "Trường Đại học Văn hóa Hà Nội|HUC",
      "Trường Đại học Mỹ thuật Việt Nam|VNUFA", "Trường Đại học Sân khấu – Điện ảnh Hà Nội|SKDA", "Nhạc viện Thành phố Hồ Chí Minh|HCMCONS",
      "Trường Đại học Sân khấu – Điện ảnh Thành phố Hồ Chí Minh|SKDAHCM", "Trường Đại học Mỹ thuật Thành phố Hồ Chí Minh|HCMUFA",
      "Trường Đại học Thể dục Thể thao Thành phố Hồ Chí Minh|USH", "Trường Đại học Văn hóa Thành phố Hồ Chí Minh|VHS",
      "Học viện Âm nhạc Huế|HAM", "Trường Đại học Thể dục Thể thao Bắc Ninh|UPES1", "Trường Đại học Thể dục Thể thao Đà Nẵng|DSU",
    ],
  },
  {
    agency: "BỘ CÔNG THƯƠNG",
    schools: [
      "Trường Đại học Công nghiệp Hà Nội|HAUI", "Trường Đại học Công nghiệp Việt–Hung|VIU", "Trường Đại học Kinh tế – Kỹ thuật Công nghiệp|UNETI",
      "Trường Đại học Điện lực|EPU", "Trường Đại học Công nghiệp Thành phố Hồ Chí Minh|IUH",
      "Trường Đại học Công Thương Thành phố Hồ Chí Minh|HUIT|Trường Đại học Công nghiệp Thực phẩm Thành phố Hồ Chí Minh", "Trường Đại học Công nghiệp Quảng Ninh|QUI",
      "Trường Đại học Công nghiệp Việt Trì|VUI", "Trường Đại học Sao Đỏ|SDU",
    ],
  },
  {
    agency: "BỘ XÂY DỰNG",
    schools: [
      "Trường Đại học Công nghệ Giao thông Vận tải|UTT", "Trường Đại học Kiến trúc Hà Nội|HAU", "Trường Đại học Kiến trúc Thành phố Hồ Chí Minh|UAH",
      "Trường Đại học Giao thông vận tải Thành phố Hồ Chí Minh|UTH", "Học viện Hàng không Việt Nam|VAA", "Trường Đại học Hàng hải Việt Nam|VMU-HP",
      "Trường Đại học Xây dựng Miền Trung|MUCE", "Trường Đại học Xây dựng Miền Tây|MTU-XD",
    ],
  },
  {
    agency: "BỘ TÀI CHÍNH",
    schools: ["Học viện Tài chính|AOF", "Học viện Chính sách và Phát triển|APD", "Trường Đại học Tài chính – Marketing|UFM", "Trường Đại học Tài chính – Quản trị kinh doanh|UFBA"],
  },
  {
    agency: "BỘ NÔNG NGHIỆP VÀ MÔI TRƯỜNG",
    schools: [
      "Học viện Nông nghiệp Việt Nam|VNUA", "Trường Đại học Lâm nghiệp|VNUF", "Trường Đại học Thủy lợi|TLU-TL",
      "Trường Đại học Tài nguyên và Môi trường Hà Nội|HUNRE", "Trường Đại học Tài nguyên và Môi trường Thành phố Hồ Chí Minh|HCMUNRE",
      "Trường Đại học Nông – Lâm Bắc Giang|BGUAF",
    ],
  },
  { agency: "NGÂN HÀNG NHÀ NƯỚC VIỆT NAM", schools: ["Học viện Ngân hàng|BAV", "Trường Đại học Ngân hàng Thành phố Hồ Chí Minh|HUB"] },
  { agency: "TỔNG LIÊN ĐOÀN LAO ĐỘNG VIỆT NAM", schools: ["Trường Đại học Công đoàn|TUU", "Trường Đại học Tôn Đức Thắng|TDTU"] },
  {
    agency: "VIỆN HÀN LÂM KHOA HỌC VÀ CÔNG NGHỆ VIỆT NAM",
    schools: ["Học viện Khoa học và Công nghệ|GUST", "Trường Đại học Khoa học và Công nghệ Hà Nội|USTH"],
  },
  { agency: "VIỆN HÀN LÂM KHOA HỌC XÃ HỘI VIỆT NAM", schools: ["Học viện Khoa học Xã hội|GASS"] },
  { agency: "HỌC VIỆN CHÍNH TRỊ QUỐC GIA HỒ CHÍ MINH", schools: ["Học viện Báo chí và Tuyên truyền|AJC"] },
  { agency: "BỘ DÂN TỘC VÀ TÔN GIÁO", schools: ["Học viện Dân tộc|VAEM"] },
  { agency: "BỘ KHOA HỌC VÀ CÔNG NGHỆ", schools: ["Học viện Công nghệ Bưu chính Viễn thông|PTIT"] },
  { agency: "BỘ NGOẠI GIAO", schools: ["Học viện Ngoại giao|DAV"] },
  { agency: "BỘ TƯ PHÁP", schools: ["Trường Đại học Luật Hà Nội|HLU"] },
  { agency: "BỘ NỘI VỤ", schools: ["Trường Đại học Lao động – Xã hội|ULSA", "Học viện Hành chính và Quản trị công|APAG"] },
  { agency: "TÒA ÁN NHÂN DÂN TỐI CAO", schools: ["Học viện Tòa án|VCA"] },
  { agency: "VIỆN KIỂM SÁT NHÂN DÂN TỐI CAO", schools: ["Trường Đại học Kiểm sát|VPU"] },
  { agency: "TRUNG ƯƠNG ĐOÀN THANH NIÊN CỘNG SẢN HỒ CHÍ MINH", schools: ["Học viện Thanh thiếu niên Việt Nam|VYA"] },
  { agency: "HỘI LIÊN HIỆP PHỤ NỮ VIỆT NAM", schools: ["Học viện Phụ nữ Việt Nam|VWA"] },
  { agency: "TẬP ĐOÀN CÔNG NGHIỆP – NĂNG LƯỢNG QUỐC GIA VIỆT NAM", schools: ["Trường Đại học Dầu khí Việt Nam|PVU"] },
  {
    agency: "BỘ QUỐC PHÒNG",
    schools: [
      "Học viện Biên phòng", "Học viện Chính trị Quân đội Nhân dân Việt Nam", "Học viện Hậu cần", "Học viện Khoa học Quân sự",
      "Học viện Kỹ thuật Mật mã", "Học viện Kỹ thuật Quân sự", "Học viện Phòng không – Không quân", "Học viện Quân y", "Học viện Quốc phòng",
      "Học viện Lục quân", "Học viện Hải quân", "Trường Đại học Sĩ quan Chính trị", "Trường Đại học Trần Quốc Tuấn", "Trường Đại học Sĩ quan Lục quân 1",
      "Trường Đại học Sĩ quan Thông tin", "Trường Đại học Sĩ quan Pháo binh", "Trường Đại học Sĩ quan Phòng hóa", "Trường Đại học Sĩ quan Đặc công",
      "Trường Đại học Văn hoá Nghệ thuật Quân đội", "Trường Đại học Sĩ quan Tăng – Thiết giáp", "Trường Đại học Nguyễn Huệ", "Trường Đại học Sĩ quan Lục quân 2",
      "Trường Đại học Ngô Quyền", "Trường Đại học Sĩ quan Công binh", "Trường Đại học Trần Đại Nghĩa", "Trường Đại học Sĩ quan Kỹ thuật Quân sự",
    ],
  },
  {
    agency: "BỘ CÔNG AN",
    schools: [
      "Học viện An ninh nhân dân", "Học viện Cảnh sát nhân dân", "Học viện Chính trị – Công an Nhân dân", "Học viện Quốc tế",
      "Học viện Phòng cháy chữa cháy và Cứu nạn cứu hộ", "Học viện Kỹ thuật và Công nghệ An ninh", "Trường Đại học An ninh nhân dân",
      "Trường Đại học Cảnh sát nhân dân", "Trường Đại học Phòng cháy chữa cháy",
    ],
  },
  // ----- Trường thuộc tỉnh/thành (đơn vị hành chính sau sáp nhập 2025) -----
  { agency: "ỦY BAN NHÂN DÂN THÀNH PHỐ HÀ NỘI", schools: ["Trường Đại học Thủ đô Hà Nội|HNMU"] },
  {
    agency: "ỦY BAN NHÂN DÂN THÀNH PHỐ HỒ CHÍ MINH",
    schools: [
      "Học viện Cán bộ Thành phố Hồ Chí Minh|HCA", "Trường Đại học Sài Gòn|SGU", "Trường Đại học Y khoa Phạm Ngọc Thạch|PNTU",
      "Trường Đại học Thủ Dầu Một|TDMU",
    ],
  },
  { agency: "ỦY BAN NHÂN DÂN THÀNH PHỐ HẢI PHÒNG", schools: ["Trường Đại học Hải Phòng|DHHP", "Trường Đại học Hải Dương|UHD"] },
  { agency: "ỦY BAN NHÂN DÂN THÀNH PHỐ ĐÀ NẴNG", schools: ["Trường Đại học Quảng Nam|QNAMUNI"] },
  { agency: "ỦY BAN NHÂN DÂN THÀNH PHỐ CẦN THƠ", schools: ["Trường Đại học Kỹ thuật – Công nghệ Cần Thơ|CTUT"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH CÀ MAU", schools: ["Trường Đại học Bạc Liêu|BLU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH ĐỒNG NAI", schools: ["Trường Đại học Đồng Nai|DNU-DN"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH HÀ TĨNH", schools: ["Trường Đại học Hà Tĩnh|HTU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH KHÁNH HÒA", schools: ["Trường Đại học Khánh Hòa|UKH"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH NGHỆ AN", schools: ["Trường Đại học Kinh tế Nghệ An|NAUE", "Trường Đại học Y khoa Vinh|VMU-VINH"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH NINH BÌNH", schools: ["Trường Đại học Hoa Lư|HLUV"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH PHÚ THỌ", schools: ["Trường Đại học Hùng Vương|HVU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH ĐẮK LẮK", schools: ["Trường Đại học Phú Yên|PYU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH QUẢNG TRỊ", schools: ["Trường Đại học Quảng Bình|QBU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH QUẢNG NGÃI", schools: ["Trường Đại học Phạm Văn Đồng|PDU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH QUẢNG NINH", schools: ["Trường Đại học Hạ Long|UHL"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH HƯNG YÊN", schools: ["Trường Đại học Thái Bình|TBU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH THANH HÓA", schools: ["Trường Đại học Hồng Đức|HDU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH ĐỒNG THÁP", schools: ["Trường Đại học Tiền Giang|TGU"] },
  { agency: "ỦY BAN NHÂN DÂN TỈNH TUYÊN QUANG", schools: ["Trường Đại học Tân Trào|TTRU"] },
  // ----- Tư thục (không có cơ quan chủ quản) -----
  {
    agency: NONE,
    schools: [
      "Trường Đại học Duy Tân|DTU-DT", "Trường Đại học Phenikaa", "Trường Đại học CMC|CMCU", "Trường Đại học Công nghệ và Quản lý Hữu Nghị|UTM-HN",
      "Trường Đại học Đại Nam|DNU-DAINAM", "Trường Đại học Đông Đô|HDIU", "Trường Đại học FPT|FPTU", "Trường Đại học Hòa Bình|HBU",
      "Trường Đại học Kinh doanh và Công nghệ Hà Nội|HUBT", "Trường Đại học Nguyễn Trãi|NTU-NTRAI", "Trường Đại học Tài chính – Ngân hàng Hà Nội|FBU",
      "Trường Đại học Thành Đô|TDU", "Trường Đại học Thăng Long|TLU-TLONG", "Trường Đại học VinUni|VINUNI", "Trường Đại học Công nghệ Sài Gòn|STU",
      "Trường Đại học Công nghệ Thành phố Hồ Chí Minh|HUTECH", "Trường Đại học Gia Định|GDU", "Trường Đại học Hoa Sen|HSU",
      "Trường Đại học Hùng Vương Thành phố Hồ Chí Minh|DHV", "Trường Đại học Kinh tế – Tài chính Thành phố Hồ Chí Minh|UEF",
      "Trường Đại học Ngoại ngữ – Tin học Thành phố Hồ Chí Minh|HUFLIT", "Trường Đại học Nguyễn Tất Thành|NTTU",
      "Trường Đại học Quản lý và Công nghệ Thành phố Hồ Chí Minh|UMT", "Trường Đại học Quốc tế Hồng Bàng|HIU", "Trường Đại học Quốc tế Sài Gòn|SIU",
      "Trường Đại học Văn Hiến|VHU", "Trường Đại học Văn Lang|VLU", "Trường Đại học Bà Rịa – Vũng Tàu|BVU", "Trường Đại học Bình Dương",
      "Trường Đại học Kinh tế – Kỹ thuật Bình Dương|BETU", "Trường Đại học Quốc tế Miền Đông|EIU", "Trường Đại học Công nghệ Đông Á|EAUT",
      "Trường Đại học Kinh Bắc|UKB", "Trường Đại học Quốc tế Bắc Hà|BHIU", "Trường Đại học Quang Trung", "Trường Đại học Phan Thiết",
      "Trường Đại học Nam Cần Thơ", "Trường Đại học Tây Đô", "Trường Đại học Võ Trường Toản", "Trường Đại học Đông Á", "Trường Đại học Kiến trúc Đà Nẵng",
      "Trường Đại học Phan Châu Trinh", "Trường Đại học Y Dược Buôn Ma Thuột", "Trường Đại học Công nghệ Đồng Nai", "Trường Đại học Công nghệ Miền Đông",
      "Trường Đại học Lạc Hồng", "Trường Đại học Hà Hoa Tiên", "Trường Đại học Lương Thế Vinh", "Trường Đại học Thành Đông", "Trường Đại học Intracom",
      "Trường Đại học Thái Bình Dương|TBD", "Trường Đại học Yersin Đà Lạt", "Trường Đại học Kinh tế Công nghiệp Long An", "Trường Đại học Tân Tạo",
      "Trường Đại học Công nghệ Vạn Xuân", "Trường Đại học Công nghiệp Vinh", "Trường Đại học Kinh tế – Công nghệ Thái Nguyên", "Trường Đại học Phú Xuân",
      "Trường Đại học Cửu Long", "Trường Đại học Trưng Vương", "Trường Đại học Quản lý và Công nghệ Hải Phòng|HPU",
      // Trường có vốn nước ngoài / tôn giáo
      "Trường Đại học RMIT Việt Nam", "Trường Đại học Fulbright Việt Nam", "Học viện Phật giáo Việt Nam tại Hà Nội", "Học viện Phật giáo Việt Nam tại Thành phố Hồ Chí Minh",
    ],
  },
];

// ---------------------------------------------------------------------------------------------------------------------

/**
 * Chuẩn hoá để so khớp: bỏ dấu (kể cả đ), chữ thường, ký tự lạ → khoảng trắng, và mở các viết tắt hay gặp
 * (ĐH → đại học, TP/TPHCM/HCM → thành phố Hồ Chí Minh…) để "ĐH Công Thương TP.HCM" trùng "Trường Đại học Công Thương Thành phố Hồ Chí Minh".
 */
export const normName = (s: string) =>
  ` ${s
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " va ")
    .replace(/[^a-z0-9]+/g, " ")} `
    .replace(/ dh /g, " dai hoc ")
    .replace(/ tphcm /g, " thanh pho ho chi minh ")
    .replace(/ tp /g, " thanh pho ")
    .replace(/ hcm /g, " ho chi minh ")
    .replace(/ thanh pho thanh pho /g, " thanh pho ")
    .replace(/ +/g, " ")
    .trim();

/** Các khoá tra cứu: tên đầy đủ, bỏ chữ "Trường", dạng viết tắt "ĐH"; kèm viết tắt riêng (nếu không trùng giữa các cơ quan). */
function buildIndex() {
  const names = new Map<string, string>();
  const abbrs = new Map<string, string | null>();
  const addName = (key: string, agency: string) => {
    if (key.length >= 6 && !names.has(key)) names.set(key, agency);
  };
  for (const g of GROUPS) {
    for (const raw of g.schools) {
      const [name, abbr, aliases] = raw.split("|");
      for (const full of [name, ...(aliases ? aliases.split(";") : [])]) {
        const n = normName(full);
        addName(n, g.agency);
        addName(n.replace(/^truong /, ""), g.agency);
      }
      if (abbr && abbr.length >= 3) {
        const a = normName(abbr);
        const old = abbrs.get(a);
        abbrs.set(a, old === undefined || old === g.agency ? g.agency : null); // trùng giữa 2 cơ quan → bỏ
      }
    }
  }
  return { names, abbrs };
}

const index = buildIndex();

/**
 * Cơ quan chủ quản của trường theo tên nơi công tác người dùng nhập.
 * Trả về: chuỗi (kể cả "" = trường không có cơ quan chủ quản) nếu nhận ra, `null` nếu không nhận ra.
 * Ưu tiên: tên trùng hẳn → tên trường nằm trong văn bản (ưu tiên tên dài nhất) → viết tắt đứng riêng.
 */
export function agencyOfInstitution(text: string): string | null {
  const t = normName(text);
  if (!t) return null;
  const exact = index.names.get(t) ?? index.names.get(t.replace(/^truong /, ""));
  if (exact !== undefined) return exact;
  const padded = ` ${t} `;
  let best: { len: number; agency: string } | null = null;
  for (const [key, agency] of index.names) {
    if (key.length >= 12 && padded.includes(` ${key} `) && (!best || key.length > best.len)) best = { len: key.length, agency };
  }
  if (best) return best.agency;
  const ab = index.abbrs.get(t);
  if (ab !== undefined && ab !== null) return ab;
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Gợi ý tên trường khi người dùng gõ vào ô "Đơn vị công tác"

interface Candidate {
  name: string;
  agency: string;
  /** Chuỗi đã chuẩn hoá của tên + tên cũ + viết tắt để so khớp. */
  hay: string;
  nameKey: string;
  abbr: string;
}

const candidates: Candidate[] = GROUPS.flatMap((g) =>
  g.schools.map((raw) => {
    const [name, abbr = "", aliases = ""] = raw.split("|");
    const nameKey = normName(name);
    return { name, agency: g.agency, nameKey, abbr: normName(abbr), hay: [nameKey, ...aliases.split(";").map(normName), normName(abbr)].join(" | ") };
  }),
);

export interface InstitutionSuggestion {
  name: string;
  agency: string;
}

/**
 * Gợi ý trường theo chữ đang gõ: mọi từ người dùng gõ phải xuất hiện (không phân biệt dấu/hoa thường, hiểu ĐH/TP/HCM, viết tắt, tên cũ)
 * trong tên trường. Xếp: trùng viết tắt > tên bắt đầu bằng chữ gõ > tên ngắn hơn.
 */
export function suggestInstitutions(query: string, limit = 8): InstitutionSuggestion[] {
  const q = normName(query);
  if (q.length < 2) return [];
  const tokens = q.split(" ");
  const hit: { c: Candidate; score: number }[] = [];
  for (const c of candidates) {
    if (!tokens.every((t) => c.hay.includes(t))) continue;
    const score =
      (c.abbr && c.abbr === q ? 0 : 1) * 1000 + (c.nameKey.replace(/^truong /, "").startsWith(q) || c.nameKey.startsWith(q) ? 0 : 500) + c.nameKey.length;
    hit.push({ c, score });
  }
  return hit
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ c }) => ({ name: c.name, agency: c.agency }));
}

/** Các cơ quan chủ quản có trong danh bạ (để admin trường chọn trong "Cài đặt trường"). */
export const listAgencies = (): string[] => [...new Set(GROUPS.map((g) => g.agency).filter(Boolean))];
