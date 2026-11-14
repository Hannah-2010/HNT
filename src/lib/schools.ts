import { FACULTIES } from "./constants";

/**
 * Danh bạ các trường dùng chung hệ thống. Mỗi trường có logo, địa chỉ, tên miền email và danh sách khoa riêng.
 *
 * Thêm trường mới: (1) chép logo vào `public/brand/<id>-logo.png` (hoặc .svg),
 * (2) thêm một mục vào `SCHOOLS` bên dưới (nhớ điền `ministry` = Bộ/ngành quản lý trường), (3) cho email quản trị của trường đó vào `ADMIN_EMAILS`.
 * Người dùng có email thuộc `domains` sẽ tự được xếp vào trường tương ứng khi đăng nhập.
 */
export interface School {
  id: string;
  /** Tên đầy đủ (hiện ở trang đăng nhập, báo cáo). */
  name: string;
  /** Tên ngắn (thanh bên). */
  shortName: string;
  /** Viết tắt (nhãn nhỏ dưới tên). */
  abbr: string;
  /** Tên miền email của trường, vd. "hcmute.edu.vn" (khớp cả tên miền con như demo.hcmute.edu.vn). */
  domains: string[];
  address: string;
  website: string;
  /** Đường dẫn logo trong thư mục public. */
  logo: string;
  /** Ảnh nền trang đăng nhập (trong thư mục public), vd. cổng trường. Không có thì dùng nền xám nhạt. */
  cover?: string;
  /**
   * Cơ quan chủ quản mặc định của trường (in ở đầu lý lịch, viết hoa), vd. "BỘ CÔNG THƯƠNG". Chỉ dùng khi không nhận ra cơ quan
   * chủ quản từ tên nơi công tác của người dùng (xem `agencyOfInstitution` trong `lib/universities.ts`). Trường tư thục: "".
   */
  ministry: string;
  /** Danh sách khoa/đơn vị của trường (dùng cho ô chọn Khoa và bộ lọc admin). */
  faculties: string[];
}

export const DEFAULT_SCHOOL_ID = "hcmute";

const SCHOOLS: School[] = [
  {
    id: "hcmute",
    name: "Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh",
    shortName: "Trường ĐH Công nghệ Kỹ thuật TP.HCM",
    abbr: "HCMUTE",
    domains: ["hcmute.edu.vn"],
    address: "1 Võ Văn Ngân, P. Thủ Đức, TP. Hồ Chí Minh",
    website: "hcmute.edu.vn",
    logo: "/brand/hcmute-logo.png",
    cover: "/brand/hcmute-cover.webp",
    ministry: "BỘ GIÁO DỤC VÀ ĐÀO TẠO",
    faculties: FACULTIES,
  },
  // Trường mẫu để thử tính năng nhiều trường; ẩn khi chạy thật trừ khi đặt SHOW_DEMO_SCHOOL=1.
  {
    id: "demo",
    name: "Trường Đại học Mẫu",
    shortName: "Trường Đại học Mẫu",
    abbr: "DEMO",
    domains: ["demo-university.edu.vn"],
    address: "123 Đường Mẫu, Quận 1, TP. Hồ Chí Minh",
    website: "demo-university.edu.vn",
    logo: "/brand/demo-logo.svg",
    ministry: "BỘ GIÁO DỤC VÀ ĐÀO TẠO",
    faculties: ["Khoa Khoa học Tự nhiên", "Khoa Khoa học Xã hội và Nhân văn", "Khoa Y Dược", "Khoa Luật", "Khoa Nông nghiệp"],
  },
];

const demoVisible = () => process.env.NODE_ENV !== "production" || process.env.SHOW_DEMO_SCHOOL === "1";

/** Các trường được phép chọn ở trang đăng nhập. */
export const listSchools = (): School[] => SCHOOLS.filter((s) => s.id !== "demo" || demoVisible());

export const getSchool = (id?: string | null): School =>
  listSchools().find((s) => s.id === id) ?? SCHOOLS.find((s) => s.id === DEFAULT_SCHOOL_ID)!;

/** Nhận diện trường theo tên miền email (chọn tên miền khớp dài nhất). */
export function schoolByEmail(email: string): School | undefined {
  const host = email.toLowerCase().split("@")[1];
  if (!host) return undefined;
  let best: { s: School; len: number } | undefined;
  for (const s of listSchools()) {
    for (const d of s.domains) {
      if ((host === d || host.endsWith(`.${d}`)) && (!best || d.length > best.len)) best = { s, len: d.length };
    }
  }
  return best?.s;
}

/** Dữ liệu trường gửi xuống trình duyệt (không có gì nhạy cảm). */
export type PublicSchool = Pick<School, "id" | "name" | "shortName" | "abbr" | "address" | "website" | "logo" | "faculties">;
export const publicSchool = (s: School): PublicSchool => ({
  id: s.id,
  name: s.name,
  shortName: s.shortName,
  abbr: s.abbr,
  address: s.address,
  website: s.website,
  logo: s.logo,
  faculties: s.faculties,
});
