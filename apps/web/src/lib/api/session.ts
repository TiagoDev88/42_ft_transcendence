import type { ListStatus } from "@/components/ui/status-badge";
import { headers } from "next/headers";
import { cache } from "react";

import { getListCounts } from "@/lib/api/lists";
import { auth } from "@/lib/auth";
import { mockSidebarCounts } from "@/mocks/session";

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

// TODO(#102, #103): read the counts from friends and chat.
export async function getSidebarCounts(): Promise<SidebarCounts> {
  return { ...mockSidebarCounts, lists: await getListCounts() };
}
