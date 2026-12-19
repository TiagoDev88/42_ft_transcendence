import type { ListStatus } from "@/components/ui/status-badge";
import { headers } from "next/headers";
import { connection } from "next/server";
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
  // Request time only (#28): Better Auth compares the session's expiry with
  // new Date(). Without connection(), Next.js would also run this in the
  // prefetch stage, where cookies are known but the time is not, and report
  // "new Date() while prerendering" in the console.
  await connection();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return null;
  }
  const { id, username, name, image } = session.user;
  return { id, username: username ?? name, name, image: image ?? null };
});

// List counts (#206), friend requests (#176) and unread messages (#183).
const noLists: Record<ListStatus, number> = { watching: 0, to_be_watched: 0, watched: 0, dropped: 0 };

export async function getSidebarCounts(): Promise<SidebarCounts> {
  const user = await getSessionUser();
  const [lists, friends, conversations] = await Promise.all([
    user ? getListCounts(user.id) : noLists,
    user ? listFriends(user.id) : null,
    user ? listConversations(user.id) : [],
  ]);
  return {
    lists,
    friendRequests: friends?.receivedRequests.length ?? 0,
    unreadMessages: conversations.reduce((sum, c) => sum + c.unreadCount, 0),
  };
}
