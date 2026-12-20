"use client";

import { usePathname, useRouter } from "next/navigation";

import { useToast } from "@/components/ui/toast";
import { notificationHref, notificationText } from "@/lib/notifications/display";
import { useSocketEvent } from "@/lib/realtime/socket-provider";

// A toast for each new notification caused by someone else (#142), on every
// logged-in page. Mounted once in the layout, so two bells never mean two
// toasts. Not on /notifications (the list shows it), not for a message
// while its conversation is open (the page reads it at once), not for a
// friend's activity next to the live feed. Notifications about my own
// account only update the badge: I just did that action. One toast per
// notification: three messages from one friend update the same notification,
// so they replace its toast ("Ana sent you 3 messages.") instead of stacking.
export function NotificationToasts() {
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();

  useSocketEvent("notification:new", ({ notification }) => {
    if (!notification.actor || notification.readAt !== null) return;
    if (pathname === "/notifications") return;
    if (notification.type === "message" && pathname === `/chat/${notification.actor.id}`) return;
    // The live feed of the Overview and of /activity already shows it.
    if (notification.type === "friend_activity" && (pathname === "/" || pathname === "/activity")) return;
    const href = notificationHref(notification);
    toast({
      key: `notification-${notification.id}`,
      variant: "info",
      title: notificationText(notification),
      action: { label: "Open", onClick: () => router.push(href) },
    });
  });

  return null;
}
