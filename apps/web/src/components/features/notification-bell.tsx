"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { iconButtonVariants } from "@/components/ui/icon-button";
import { useSocketEvent } from "@/lib/realtime/socket-provider";
import { cn } from "@/lib/utils";

type NotificationBellProps = {
  // My unread count when the server rendered the page.
  initialUnread: number;
  // "md" in the desktop top bar, "touch" in the mobile header.
  size?: "md" | "touch";
  variant?: "outline" | "ghost";
};

// The bell of the top bar and the mobile header (#142): a link to
// /notifications with my unread count. Every notification event carries the
// new count, so all my tabs show the same number without asking the server.
export function NotificationBell({ initialUnread, size = "md", variant = "outline" }: NotificationBellProps) {
  const [unread, setUnread] = useState(initialUnread);
  // The server sends a new count when the page is refreshed (router.refresh()
  // after a reconnection): take it, it includes what happened while offline.
  const [lastInitial, setLastInitial] = useState(initialUnread);
  if (initialUnread !== lastInitial) {
    setLastInitial(initialUnread);
    setUnread(initialUnread);
  }

  useSocketEvent("notification:new", ({ unreadCount }) => setUnread(unreadCount));
  useSocketEvent("notification:updated", ({ unreadCount }) => setUnread(unreadCount));
  useSocketEvent("notification:deleted", ({ unreadCount }) => setUnread(unreadCount));

  const label = unread === 0 ? "Notifications" : `Notifications, ${unread} unread`;
  return (
    <Link
      href="/notifications"
      aria-label={label}
      className={cn(iconButtonVariants({ variant, size }), "relative")}
    >
      <Bell aria-hidden="true" size={size === "touch" ? 20 : 18} strokeWidth={1.5} />
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-accent px-1 text-2xs font-semibold text-accent-fg tabular-nums"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
