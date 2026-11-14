/** Các thẻ con của từng trang: hiển thị trong sidebar (dạng cây) và thanh tab của trang, đồng bộ qua `?tab=`. */
export interface NavTab {
  id: string;
  label: string;
}

export const OVERVIEW_TABS: NavTab[] = [
  { id: "overview", label: "Tổng quan" },
  { id: "publications", label: "Công bố khoa học" },
];

export const PROFILE_TABS: NavTab[] = [
  { id: "basic", label: "Thông tin cơ bản" },
  { id: "education", label: "Đào tạo" },
  { id: "work", label: "Công tác" },
  { id: "projects", label: "Đề tài" },
  { id: "publications", label: "Công bố khoa học" },
  { id: "awards", label: "Giải thưởng" },
  { id: "extra", label: "Thông tin bổ sung" },
  { id: "online", label: "Hồ sơ trực tuyến" },
];

/** Trang đứng sau Hồ sơ khoa học trong sidebar (nút "Tiếp" ở thẻ cuối chuyển tới đây). */
export const AFTER_PROFILE_HREF = "/nhap-cv";

export const ADMIN_TABS: NavTab[] = [
  { id: "users", label: "Người dùng & hồ sơ" },
  { id: "report", label: "Báo cáo NCKH" },
  { id: "match", label: "Ghép hướng nghiên cứu" },
  { id: "sjr", label: "Dữ liệu SJR (Q1–Q4)" },
  { id: "audit", label: "Nhật ký bảo mật" },
  { id: "school", label: "Cài đặt trường" },
];

/** Quản lý đơn vị chỉ cần xem giảng viên và báo cáo của đơn vị mình. */
export const MANAGER_TABS: NavTab[] = [ADMIN_TABS[0], ADMIN_TABS[1]];

/** Nhà phát triển: số liệu hệ thống và dữ liệu SJR dùng chung — không có dữ liệu giảng viên. */
export const DEVELOPER_TABS: NavTab[] = [
  { id: "system", label: "Hệ thống" },
  ADMIN_TABS[3],
];

/** Các thẻ của trang quản trị theo vai trò. */
export const consoleTabsFor = (role: string, support = false): NavTab[] =>
  role === "developer"
    ? support
      ? [DEVELOPER_TABS[0], ADMIN_TABS[0], DEVELOPER_TABS[1]] // đang được admin trường cấp hỗ trợ: thêm thẻ xem giảng viên (đã ẩn thông tin cá nhân)
      : DEVELOPER_TABS
    : role === "manager"
      ? MANAGER_TABS
      : ADMIN_TABS;

/** Tên mục quản trị ở sidebar theo vai trò. */
export const consoleLabelFor = (role: string) =>
  role === "developer" ? "Hệ thống" : role === "manager" ? "Quản lý đơn vị" : "Admin Dashboard";
