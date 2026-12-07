import { messageUserIdSchema } from "@juno/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { Conversation } from "@/components/features/conversation";
import { ConversationList } from "@/components/features/conversation-list";
import { getFriendProfile, getFriendRelationship } from "@/lib/api/friends";
import { getConversationHistory, listConversations } from "@/lib/api/messages";
import { requirePageUser } from "@/lib/api/require-user";

// The other user, or 404 for a bad id, an unknown user, or myself.
// cache: the page and its <title> ask once per request.
const load = cache(async (userId: string) => {
  const me = await requirePageUser();
  if (!messageUserIdSchema.safeParse(userId).success || userId === me.id) notFound();
  const friend = await getFriendProfile(userId).catch(() => null);
  if (!friend) notFound();
  return { me, friend };
});

export async function generateMetadata({ params }: PageProps<"/chat/[userId]">): Promise<Metadata> {
  const { friend } = await load((await params).userId);
  return { title: `${friend.name} · Messages · JUNO` };
}

// One conversation (#103). Phones: the conversation alone, with a back
// button. From md up: the list on the left, the conversation on the right.
// The history stays after the friendship ends; sending is then refused.
export default async function ConversationPage({ params }: PageProps<"/chat/[userId]">) {
  const { me, friend } = await load((await params).userId);
  const [history, relationship, conversations] = await Promise.all([
    getConversationHistory(me.id, friend.id, { limit: 30 }),
    getFriendRelationship(me.id, friend.id),
    listConversations(me.id),
  ]);

  return (
    <div className="md:grid md:grid-cols-[18rem_1fr] md:gap-4 lg:grid-cols-[22rem_1fr]">
      <nav aria-label="Conversations" className="hidden md:block">
        <h1 className="sr-only">Messages</h1>
        <ConversationList conversations={conversations} meId={me.id} activeId={friend.id} />
      </nav>
      <Conversation
        key={friend.id}
        meId={me.id}
        friend={friend}
        initial={history.messages}
        initialCursor={history.hasMore ? history.nextCursor : null}
        canMessage={relationship.status === "friends"}
      />
    </div>
  );
}
