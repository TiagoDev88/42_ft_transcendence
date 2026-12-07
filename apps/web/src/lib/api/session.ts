import type { ListStatus } from "@/components/ui/status-badge";
import { headers } from "next/headers";
import { cache } from "react";

import { listFriends } from "@/lib/api/friends";
import { getListCounts } from "@/lib/api/lists";
import { listConversations } from "@/lib/api/messages";
import { auth } from "@/lib/auth";

// The logged-in user, as the session returns it (auth D-4: id, username, name),
// plus the avatar path.
export type SessionUser = {
  id: string;
  username: string;
  name: string;
  image: string | null;
};

// Numbers shown next to the sidebar items.
export type SidebarCounts = {
  lists: Record<ListStatus, number>;
  friendRequests: number;
  unreadMessages: number;
};

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return null;
  }
  const { id, username, name, image } = session.user;
  return { id, username: username ?? name, name, image: image ?? null };
});

// Friend requests (#176) and unread messages (#183) are real; the list
// counts still come from the lists mock (#158).
export async function getSidebarCounts(): Promise<SidebarCounts> {
  const user = await getSessionUser();
  const [lists, friends, conversations] = await Promise.all([
    getListCounts(),
    user ? listFriends(user.id) : null,
    user ? listConversations(user.id) : [],
  ]);
  return {
    lists,
    friendRequests: friends?.receivedRequests.length ?? 0,
    unreadMessages: conversations.reduce((sum, c) => sum + c.unreadCount, 0),
  };
}
