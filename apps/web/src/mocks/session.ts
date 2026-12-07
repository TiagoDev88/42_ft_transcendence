// Mock data for the layout until friends and chat exist (D-11).
// Only src/lib/api/ imports this file.

import type { SidebarCounts } from "@/lib/api/session";

// The list counts come from the lists mock (src/mocks/library.ts), the
// friend requests from the database (#176).
export const mockSidebarCounts: Omit<SidebarCounts, "lists" | "friendRequests"> = {
  unreadMessages: 3,
};
