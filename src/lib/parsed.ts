import { uid } from "./rules";
import type { Award, Basic, Degree, DegreeLevel, Language, Profile, Project, Publication, WorkItem } from "./types";

type Any = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const list = (v: unknown): Any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

function level(v: string): DegreeLevel | null {
  const t = v.toLowerCase();
  if (t.includes("tiến sĩ") || t.includes("tien-si") || t === "ts" || t.includes("phd")) return "tien-si";
  if (t.includes("thạc") || t.includes("thac-si") || t.includes("master")) return "thac-si";
  if (t.includes("đại học") || t.includes("dai-hoc") || t.includes("cử nhân") || t.includes("kỹ sư") || t.includes("bachelor")) return "dai-hoc";
  return null;
}

/** Chuẩn hoá JSON do AI trả về thành dữ liệu hợp lệ cho hồ sơ. */
export function normalizeParsed(raw: unknown): Pick<Profile, "degrees" | "languages" | "work" | "projects" | "publications" | "awards"> & {
  basic: Partial<Basic>;
} {
  const r = (raw ?? {}) as Any;
  const b = (r.basic ?? {}) as Any;
  const basic: Partial<Basic> = {};
  const keys: (keyof Basic)[] = [
    "fullName", "birthDate", "birthPlace", "hometown", "ethnicity", "academicTitleYear", "position",
    "workUnit", "faculty", "department", "address", "phoneOffice", "phoneHome", "phoneMobile", "fax",
    "email", "citizenId", "citizenIssuedDate", "citizenIssuedPlace",
  ];
  for (const k of keys) {
    const v = s(b[k]);
    if (v) (basic as Any)[k] = v;
  }
  if (s(b.gender) === "Nữ" || s(b.gender) === "Nam") basic.gender = s(b.gender) as Basic["gender"];
  const t = s(b.academicTitle);
  if (t === "Phó giáo sư" || t === "Giáo sư") basic.academicTitle = t;

  const degrees: Degree[] = [];
  for (const d of list(r.degrees)) {
    const lv = level(s(d.level));
    if (!lv) continue;
    degrees.push({
      id: uid(), level: lv, system: s(d.system) || "Chính quy", major: s(d.major),
      institution: s(d.institution), country: s(d.country) || "Việt Nam", year: s(d.year), thesis: s(d.thesis),
    });
  }
  const languages: Language[] = list(r.languages)
    .map((l) => ({ id: uid(), language: s(l.language), level: s(l.level), note: s(l.note) }))
    .filter((l) => l.language);
  const work: WorkItem[] = list(r.work)
    .map((w) => ({ id: uid(), from: s(w.from), to: s(w.to), unit: s(w.unit), role: s(w.role), desc: s(w.desc) }))
    .filter((w) => w.unit);
  const projects: Project[] = list(r.projects)
    .map((p) => ({
      id: uid(), name: s(p.name), startYear: s(p.startYear), endYear: s(p.endYear), level: s(p.level),
      role: s(p.role), rank: s(p.rank), budget: s(p.budget), budgetUnit: s(p.budgetUnit) || "triệu VND",
    }))
    .filter((p) => p.name);
  const publications: Publication[] = list(r.publications)
    .map((p) => {
      const kind = (["journal", "conference", "book"] as const).find((k) => k === s(p.kind)) ?? "journal";
      const form = kind === "journal" ? "Tạp chí trong nước" : kind === "conference" ? "Hội thảo trong nước" : "Giáo trình";
      return {
        id: uid(), kind, form, title: s(p.title), authors: s(p.authors), venue: s(p.venue), issn: s(p.issn),
        doi: s(p.doi), year: s(p.year), month: s(p.month), note: s(p.note), verify: "" as const, verifyUrl: "",
      };
    })
    .filter((p) => p.title);
  const awards: Award[] = list(r.awards)
    .map((a) => ({
      id: uid(), kind: (s(a.kind) === "chuyen-giao" ? "chuyen-giao" : "kh-cn") as Award["kind"],
      name: s(a.name), issuer: s(a.issuer), year: s(a.year), content: s(a.content),
    }))
    .filter((a) => a.name);

  return { basic, degrees, languages, work, projects, publications, awards };
}
