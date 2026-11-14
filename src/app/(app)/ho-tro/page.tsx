import { ChatPanel } from "@/components/profile/chat-panel";
import { PageHeader } from "@/components/ui/primitives";

export default function SupportPage() {
  return (
    <div>
      <PageHeader
        title="Trợ lý AI"
      />
      <ChatPanel />
    </div>
  );
}
