import { ExportPanel } from "@/components/profile/export-panel";
import { PageHeader } from "@/components/ui/primitives";
import { readDb } from "@/lib/db";
import { emptyProfile } from "@/lib/rules";
import { requireApproved, schoolOf } from "@/lib/session";

export default async function ExportPage() {
  const user = await requireApproved();
  const db = await readDb({ userId: user.id });
  const p = db.profiles[user.id] ?? emptyProfile(user.name, user.email, schoolOf(user).name);
  return (
    <div>
      <PageHeader
        title="Xuất Lý lịch khoa học"
      />
      <ExportPanel profile={p} />
    </div>
  );
}
