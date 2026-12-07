import { MessagesSquare } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

// /chat/<an id that is not a JUNO user> (#103).
export default function ConversationNotFound() {
  return (
    <div className="flex flex-1 items-center justify-center py-16">
      <EmptyState
        icon={MessagesSquare}
        title="Conversation not found"
        text="This person is not on JUNO, or the link is wrong."
        className="w-full max-w-lg"
        action={
          <Link href="/chat" className={buttonVariants()}>
            Back to messages
          </Link>
        }
      />
    </div>
  );
}
