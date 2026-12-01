import type { ListStatus } from "@/components/ui/status-badge";
import { mockSidebarCounts, mockUser } from "@/mocks/session";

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

// TODO(#38): read the user from the Better Auth session.
export async function getSessionUser(): Promise<SessionUser> {
  return mockUser;
}

// TODO(#89, #102, #103): read the counts from lists, friends and chat.
export async function getSidebarCounts(): Promise<SidebarCounts> {
  return mockSidebarCounts;
}
