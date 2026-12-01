// Mock data for the layout until auth (#38) and lists (#89) exist (D-11).
// Only src/lib/api/ imports this file.

import type { SessionUser, SidebarCounts } from "@/lib/api/session";

export const mockUser: SessionUser = {
  id: "3f2a9c1e-7b4d-4c1a-9e2f-1a2b3c4d5e6f",
  username: "maya",
  name: "Maya Chen",
  image: null,
};

export const mockSidebarCounts: SidebarCounts = {
  lists: { watching: 4, to_be_watched: 38, watched: 148, dropped: 6 },
  friendRequests: 2,
  unreadMessages: 3,
};
