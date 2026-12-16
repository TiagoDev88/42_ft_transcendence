import { ConnectionStatus } from "@/components/features/connection-status";
import { NotificationToasts } from "@/components/features/notification-toasts";
import { Footer } from "@/components/layout/footer";
import { MobileHeader } from "@/components/layout/mobile-header";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { requirePageUser } from "@/lib/api/require-user";
import { getSidebarCounts } from "@/lib/api/session";
import { countUnread } from "@/lib/notifications/service";
import { SocketProvider } from "@/lib/realtime/socket-provider";

// Shell of every logged-in page (#77): sidebar from 768 px, mobile header with
// a drawer below it, top bar and footer.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requirePageUser();
  const [counts, unreadNotifications] = await Promise.all([getSidebarCounts(), countUnread(user.id)]);

  return (
    // One live connection for every logged-in page (#99).
    <SocketProvider meId={user.id}>
      <div className="flex min-h-dvh flex-1">
        <Sidebar user={user} counts={counts} className="hidden md:flex" />

        <div className="flex min-w-0 flex-1 flex-col">
          <MobileHeader
            user={user}
            counts={counts}
            unreadNotifications={unreadNotifications}
            className="flex md:hidden"
          />

          <div className="flex flex-1 flex-col gap-10 px-4 pt-5 md:px-10 md:pt-5.5">
            <div className="hidden md:block">
              <TopBar unreadNotifications={unreadNotifications} />
            </div>
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </div>
      </div>
      <ConnectionStatus />
      <NotificationToasts />
    </SocketProvider>
  );
}
