import type { Metadata } from "next";

import { NotificationList } from "@/components/features/notification-list";
import { SectionHeader } from "@/components/ui/section-header";
import { requirePageUser } from "@/lib/api/require-user";
import { listNotifications } from "@/lib/notifications/service";

export const metadata: Metadata = { title: "Notifications · JUNO" };

// Notifications (bonus #142): the first page comes from the service, then the
// list follows the notification:* events (docs/realtime/events.md).
export default async function NotificationsPage() {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const page = await listNotifications(me.id, { limit: 20, cursor: undefined });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 md:gap-8">
      <SectionHeader as="h1" eyebrow="Inbox" title="Notifications" />
      <NotificationList initial={page} />
    </div>
  );
}
