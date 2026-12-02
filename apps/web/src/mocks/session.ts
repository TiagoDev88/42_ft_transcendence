// Mock data for the layout until lists (#89) exist (D-11).
// Only src/lib/api/ imports this file.

import type { SidebarCounts } from "@/lib/api/session";


export const mockSidebarCounts: SidebarCounts = {
  lists: { watching: 4, to_be_watched: 38, watched: 148, dropped: 6 },
  friendRequests: 2,
  unreadMessages: 3,
};
