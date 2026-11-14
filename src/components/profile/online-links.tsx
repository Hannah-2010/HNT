import { Briefcase, ExternalLink, GitBranch, Globe, GraduationCap, IdCard, Link2, Share2, Users } from "lucide-react";
import type { ReactNode } from "react";
import { ONLINE_LINKS, safeUrl } from "@/lib/rules";
import type { OnlineProfile } from "@/lib/types";

const ICON: Record<string, ReactNode> = {
  scholar: <GraduationCap size={14} />,
  website: <Globe size={14} />,
  linkedin: <Briefcase size={14} />,
  researchgate: <Share2 size={14} />,
  github: <GitBranch size={14} />,
  facebook: <Users size={14} />,
};

/** Danh sách liên kết trực tuyến dạng chip. Chỉ render liên kết http/https hợp lệ. */
export function OnlineLinks({ online, empty }: { online?: OnlineProfile; empty?: string }) {
  if (!online) return empty ? <p className="text-[14px] text-muted">{empty}</p> : null;
  const items: { key: string; label: string; href: string; icon: ReactNode }[] = [];

  const orcid = online.orcid.trim().replace(/^https?:\/\/orcid\.org\//i, "");
  if (orcid) items.push({ key: "orcid", label: `ORCID ${orcid}`, href: `https://orcid.org/${encodeURIComponent(orcid)}`, icon: <IdCard size={14} /> });
  for (const l of ONLINE_LINKS) {
    const href = safeUrl(online[l.key]);
    if (href) items.push({ key: l.key, label: l.label.replace(" URL", ""), href, icon: ICON[l.key] });
  }
  for (const o of online.others) {
    const href = safeUrl(o.url);
    if (href && o.label.trim()) items.push({ key: `o-${o.id}`, label: o.label, href, icon: <Link2 size={14} /> });
  }

  if (!items.length) return empty ? <p className="text-[14px] text-muted">{empty}</p> : null;
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((i) => (
        <li key={i.key}>
          <a
            href={i.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-bg px-3 py-1 text-[13px] text-accent-strong hover:bg-inverse"
          >
            {i.icon}
            {i.label}
            <ExternalLink size={11} className="text-faint" />
          </a>
        </li>
      ))}
    </ul>
  );
}
