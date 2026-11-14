import { AdminConsole } from "@/components/admin/admin-console";
import { PageHeader } from "@/components/ui/primitives";
import { consoleLabelFor } from "@/lib/nav-tabs";
import { readDb } from "@/lib/db";
import { effectiveSchool } from "@/lib/school-config";
import { requireConsolePage } from "@/lib/session";

export default async function AdminPage() {
  const user = await requireConsolePage();
  // Nhà phát triển đang được cấp hỗ trợ: dùng danh sách khoa của trường đó
  const school = effectiveSchool(await readDb({ none: true }), user.supportSchools?.[0] ?? user.schoolId);
  const unit = user.role === "manager" && user.scope ? [user.scope.department, user.scope.faculty].filter(Boolean).join(" · ") : "";
  return (
    <div>
      <PageHeader title={unit ? `${consoleLabelFor(user.role)}: ${unit}` : consoleLabelFor(user.role)} />
      <div className="mt-6">
        <AdminConsole role={user.role} support={Boolean(user.supportSchools?.length)} faculties={school.faculties} />
      </div>
    </div>
  );
}
