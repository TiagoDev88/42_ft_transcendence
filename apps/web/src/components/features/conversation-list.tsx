import type { ChatConversation } from "@juno/shared";
import { MessagesSquare } from "lucide-react";
import Link from "next/link";

import { PresenceAvatar } from "@/components/features/presence";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

type ConversationListProps = {
  conversations: ChatConversation[];
  meId: string;
  // The friend whose conversation is open, highlighted in the list.
  activeId?: string;
};

const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" });

// My conversations, most recent first (#103): friend, last message, unread.
export function ConversationList({ conversations, meId, activeId }: ConversationListProps) {
  if (conversations.length === 0) {
    return (
      <EmptyState
        icon={MessagesSquare}
        headingLevel={2}
        title="No conversations yet"
        text="Open a friend's chat from your friends list to say hello."
        action={
          <Link href="/friends" className={buttonVariants()}>
            Go to friends
          </Link>
        }
      />
    );
  }

  return (
    <ul className="flex flex-col gap-1">
      {conversations.map(({ friend, lastMessage, unreadCount }) => {
        const mine = lastMessage.senderId === meId;
        return (
          <li key={friend.id}>
            <Link
              href={`/chat/${friend.id}`}
              aria-current={friend.id === activeId ? "page" : undefined}
              className={cn(
                "flex min-h-16 items-center gap-3 rounded-lg px-3 py-2.5 text-text hover:bg-surface-raised hover:text-text",
                friend.id === activeId && "bg-surface-raised",
              )}
            >
              <PresenceAvatar userId={friend.id} name={friend.name} src={friend.image} size="md" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">{friend.name}</span>
                  <span className="shrink-0 text-xs text-text-subtle">
                    {day.format(new Date(lastMessage.createdAt))}
                  </span>
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className={cn("truncate text-sm", unreadCount > 0 ? "text-text" : "text-text-muted")}>
                    {mine && "You: "}
                    {lastMessage.content}
                  </span>
                  {unreadCount > 0 && (
                    <Badge variant="accent">
                      {unreadCount}
                      <span className="sr-only"> unread</span>
                    </Badge>
                  )}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
