import { MessagesSquare } from "lucide-react";
import type { Metadata } from "next";

import { ConversationList } from "@/components/features/conversation-list";
import { SectionHeader } from "@/components/ui/section-header";
import { listConversations } from "@/lib/api/messages";
import { requirePageUser } from "@/lib/api/require-user";

export const metadata: Metadata = { title: "Messages · JUNO" };

// Chat (#103, screens.md): my conversations. On phones only the list; the
// conversation opens as its own page (/chat/[userId]) with a back button.
// From md up, the list sits next to an empty panel.
export default async function ChatPage() {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const conversations = await listConversations(me.id);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader as="h1" eyebrow="Chat" title="Messages" />
      <div className="md:grid md:grid-cols-[18rem_1fr] md:gap-4 lg:grid-cols-[22rem_1fr]">
        <nav aria-label="Conversations">
          <ConversationList conversations={conversations} meId={me.id} />
        </nav>
        {conversations.length > 0 && (
          <div className="hidden min-h-96 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border-strong text-text-muted md:flex">
            <MessagesSquare aria-hidden="true" size={28} strokeWidth={1.5} />
            <p className="text-sm">Choose a conversation.</p>
          </div>
        )}
      </div>
    </div>
  );
}
