import type { AcademicTitle, DegreeLevel, Profile, Extra, OnlineProfile } from "./types";

export const DEGREE_LABEL: Record<DegreeLevel, string> = {
  "dai-hoc": "Đại học (Cử nhân/Kỹ sư)",
  "thac-si": "Thạc sĩ",
  "tien-si": "Tiến sĩ",
};

export const DEGREE_RANK: Record<DegreeLevel, number> = {
  "dai-hoc": 1,
  "thac-si": 2,
  "tien-si": 3,
};

/** Tên đề tài tốt nghiệp chuẩn hoá theo học vị. */
export const THESIS_LABEL: Record<DegreeLevel, string> = {
  "dai-hoc": "Tên khóa luận",
  "thac-si": "Tên luận văn",
  "tien-si": "Tên luận án",
};

/** Học vị tối thiểu để được chọn các tuỳ chọn hỗ trợ (chỉnh tại đây khi quy chế thay đổi). */
export const MIN_DEGREE = {
  council: "tien-si" as DegreeLevel,
  mentor: "thac-si" as DegreeLevel,
};

export const TITLE_REQUIRES: Record<Exclude<AcademicTitle, "">, DegreeLevel> = {
  "Phó giáo sư": "tien-si",
  "Giáo sư": "tien-si",
};

export function highestDegreeRank(p: Pick<Profile, "degrees">): number {
  return p.degrees.reduce((m, d) => Math.max(m, DEGREE_RANK[d.level] ?? 0), 0);
}

export interface Highest {
  label: string;
  since: string;
}

/** Chức danh / học vị cao nhất và thời điểm đạt được. */
export function highestQualification(p: Pick<Profile, "degrees" | "basic">): Highest {
  const t = p.basic.academicTitle;
  if (t) return { label: t, since: p.basic.academicTitleYear };
  let best: { rank: number; label: string; since: string } | null = null;
  for (const d of p.degrees) {
    const rank = DEGREE_RANK[d.level];
    if (!best || rank > best.rank || (rank === best.rank && d.year > best.since)) {
      best = { rank, label: DEGREE_LABEL[d.level].split(" (")[0], since: d.year };
    }
  }
  return best ? { label: best.label, since: best.since } : { label: "Chưa cập nhật", since: "" };
}

export function canUse(p: Pick<Profile, "degrees">, need: keyof typeof MIN_DEGREE): boolean {
  return highestDegreeRank(p) >= DEGREE_RANK[MIN_DEGREE[need]];
}

/** Trả về danh sách lỗi ràng buộc nghiệp vụ (rỗng nếu hợp lệ). */
export function validateProfile(p: Profile): string[] {
  const errors: string[] = [];
  const t = p.basic.academicTitle;
  if (t && highestDegreeRank(p) < DEGREE_RANK[TITLE_REQUIRES[t]]) {
    errors.push(`Chức danh "${t}" yêu cầu có học vị Tiến sĩ.`);
  }
  if (p.extra.council && !canUse(p, "council")) {
    errors.push("Tham gia hội đồng yêu cầu học vị tối thiểu là Tiến sĩ.");
  }
  if (p.extra.mentor && !canUse(p, "mentor")) {
    errors.push("Làm người hướng dẫn yêu cầu học vị tối thiểu là Thạc sĩ.");
  }

  // Ràng buộc định dạng dữ liệu
  const b = p.basic;
  (
    [
      ["Điện thoại cơ quan", b.phoneOffice],
      ["Điện thoại nhà riêng", b.phoneHome],
      ["Di động", b.phoneMobile],
    ] as const
  ).forEach(([label, v]) => {
    const e = phoneError(v);
    if (e) errors.push(`${label}: ${e}`);
  });
  const cccd = citizenIdError(b.citizenId);
  if (cccd) errors.push(`CCCD: ${cccd}`);
  if (isFutureDate(b.birthDate)) errors.push("Ngày sinh không được ở tương lai.");
  if (isFutureDate(b.citizenIssuedDate)) errors.push("Ngày cấp CCCD không được ở tương lai.");
  p.work.forEach((w) => {
    if (isFutureDate(w.from) || isFutureDate(w.to)) errors.push(`Quá trình công tác "${w.unit}": ngày không được ở tương lai.`);
    if (w.from && w.to && w.to < w.from) errors.push(`Quá trình công tác "${w.unit}": ngày kết thúc trước ngày bắt đầu.`);
  });
  p.projects.forEach((x) => {
    const e = projectError(x);
    if (e) errors.push(`Đề tài "${x.name}": ${e}`);
  });
  const year = new Date().getFullYear();
  p.publications.forEach((x) => {
    if (x.year && Number(x.year) > year) errors.push(`Công bố "${x.title}": năm xuất bản không được ở tương lai.`);
    if (x.quartile && !["Q1", "Q2", "Q3", "Q4"].includes(x.quartile)) errors.push(`Công bố "${x.title}": xếp hạng Q không hợp lệ.`);
  });

  // Hồ sơ trực tuyến
  const o = p.online ?? emptyOnline();
  const oe = orcidError(o.orcid);
  if (oe) errors.push(`ORCID: ${oe}`);
  ONLINE_LINKS.forEach((l) => {
    const e = urlError(o[l.key], l.hosts);
    if (e) errors.push(`${l.label}: ${e}`);
  });
  o.others.forEach((x) => {
    if (!x.label.trim()) errors.push("Liên kết khác: cần nhập tên mạng/trang.");
    const e = urlError(x.url);
    if (e || !x.url.trim()) errors.push(`Liên kết "${x.label || "khác"}": ${e || "cần nhập địa chỉ https://"}`);
  });
  if (o.bio.length > BIO_MAX) errors.push(`Giới thiệu ngắn tối đa ${BIO_MAX} ký tự.`);
  return errors;
}

// ---------- Hồ sơ trực tuyến ----------
export const BIO_MAX = 500;
export const MAX_OTHER_LINKS = 5;

/** Các mạng/nhà cung cấp có sẵn: khoá trong OnlineProfile, nhãn, gợi ý và miền hợp lệ. */
export const ONLINE_LINKS = [
  { key: "scholar", label: "Google Scholar URL", placeholder: "https://scholar.google.com/citations?user=…", hosts: ["scholar.google."] },
  { key: "website", label: "Website cá nhân", placeholder: "https://", hosts: [] },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://www.linkedin.com/in/…", hosts: ["linkedin.com"] },
  { key: "researchgate", label: "ResearchGate", placeholder: "https://www.researchgate.net/profile/…", hosts: ["researchgate.net"] },
  { key: "github", label: "GitHub", placeholder: "https://github.com/…", hosts: ["github.com"] },
  { key: "facebook", label: "Facebook", placeholder: "https://www.facebook.com/…", hosts: ["facebook.com", "fb.com"] },
] as const;

export function emptyOnline(): OnlineProfile {
  return { orcid: "", scholar: "", website: "", linkedin: "", researchgate: "", github: "", facebook: "", bio: "", others: [] };
}

/** Chỉ cho phép liên kết http/https (chặn javascript:, data:…); trả "" nếu không hợp lệ. */
export function safeUrl(v: string): string {
  const s = v.trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

export function orcidError(v: string): string {
  const s = v.trim().replace(/^https?:\/\/orcid\.org\//i, "");
  if (!s) return "";
  if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(s)) return "phải có dạng 0000-0000-0000-0000.";
  return "";
}

export function urlError(v: string, hosts: readonly string[] = []): string {
  const s = v.trim();
  if (!s) return "";
  const u = safeUrl(s);
  if (!u) return "phải là địa chỉ bắt đầu bằng https://";
  if (hosts.length) {
    const host = new URL(u).hostname.toLowerCase();
    if (!hosts.some((h) => host === h || host.endsWith(`.${h}`) || host.startsWith(h) || host.includes(h))) {
      return `phải là liên kết của ${hosts[0].replace(/\.$/, "")}.`;
    }
  }
  return "";
}

/** Bổ sung các trường mới cho hồ sơ cũ (tương thích ngược). */
export function withDefaults(p: Profile): Profile {
  return { ...p, online: { ...emptyOnline(), ...(p.online ?? {}), others: p.online?.others ?? [] } };
}

// ---------- Hàm kiểm tra dùng chung cho client & server ----------
export const todayIso = () => new Date().toISOString().slice(0, 10);

/** Ngày dạng YYYY-MM-DD (hoặc YYYY-MM) nằm sau hôm nay. */
export function isFutureDate(iso: string): boolean {
  if (!iso) return false;
  return iso.slice(0, 10) > todayIso() || (iso.length === 7 && iso > todayIso().slice(0, 7));
}

export function phoneError(v: string): string {
  const s = v.replace(/[\s.-]/g, "");
  if (!s) return "";
  if (!/^\d+$/.test(s)) return "chỉ được nhập chữ số.";
  if (s.length !== 10) return `phải đủ 10 số (đang có ${s.length}).`;
  return "";
}

export function citizenIdError(v: string): string {
  const s = v.replace(/\s/g, "");
  if (!s) return "";
  if (!/^\d+$/.test(s)) return "chỉ được nhập chữ số.";
  if (s.length !== 12) return `phải đủ 12 số (đang có ${s.length}).`;
  return "";
}

/** Đề tài không đạt / chưa nghiệm thu thì không bắt buộc năm nghiệm thu. */
export const NO_END_YEAR_RANKS = ["Không đạt", "Chưa nghiệm thu"];

export function projectError(x: Pick<Profile["projects"][number], "startYear" | "endYear" | "rank">): string {
  const year = new Date().getFullYear();
  if (x.startYear && Number(x.startYear) > year) return "năm bắt đầu không được ở tương lai.";
  if (x.endYear && Number(x.endYear) > year) return "năm nghiệm thu không được ở tương lai.";
  if (x.startYear && x.endYear && Number(x.endYear) < Number(x.startYear)) return "năm nghiệm thu trước năm bắt đầu.";
  if (!x.endYear && !NO_END_YEAR_RANKS.includes(x.rank)) {
    return "cần nhập năm nghiệm thu (hoặc chọn xếp hạng Không đạt/Chưa nghiệm thu).";
  }
  return "";
}

export function emptyExtra(): Extra {
  return {
    visiting: false,
    visitingFields: [],
    consulting: false,
    research: false,
    researchDirections: [],
    council: false,
    mentor: false,
  };
}

export function emptyProfile(name = "", email = "", workUnit = "Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh"): Profile {
  return {
    basic: {
      fullName: name,
      gender: "Nam",
      birthDate: "",
      birthPlace: "",
      hometown: "",
      ethnicity: "Kinh",
      academicTitle: "",
      academicTitleYear: "",
      academicTitleMajor: "",
      position: "",
      workUnit,
      faculty: "",
      department: "",
      address: "",
      addressMapUrl: "",
      phoneOffice: "",
      phoneHome: "",
      phoneMobile: "",
      fax: "",
      email,
      citizenId: "",
      citizenIssuedDate: "",
      citizenIssuedPlace: "",
    },
    degrees: [],
    languages: [],
    work: [],
    projects: [],
    publications: [],
    awards: [],
    subjects: [],
    extra: emptyExtra(),
    online: emptyOnline(),
    updatedAt: new Date().toISOString(),
  };
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** Số bản ghi của từng thẻ trong hồ sơ (hiện cạnh tên thẻ ở sidebar). */
export function profileTabCounts(p: Profile): Record<string, number> {
  return {
    education: p.degrees.length + (p.basic.academicTitle ? 1 : 0) + p.languages.length,
    work: p.work.length,
    projects: p.projects.length,
    publications: p.publications.length,
    awards: p.awards.length,
  };
}
