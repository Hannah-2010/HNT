import { CvImport } from "@/components/profile/cv-import";
import { PageHeader } from "@/components/ui/primitives";

export default function ImportPage() {
  return (
    <div>
      <PageHeader
        title="Nhập hồ sơ từ CV / LLKH có sẵn"
      />
      <CvImport />
    </div>
  );
}
