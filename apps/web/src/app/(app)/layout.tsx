import { Footer } from "@/components/layout/footer";
import { MobileHeader } from "@/components/layout/mobile-header";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { getSessionUser, getSidebarCounts } from "@/lib/api/session";
import { redirect } from "next/navigation";

// Shell of every logged-in page (#77): sidebar from 768 px, mobile header with
// a drawer below it, top bar and footer.
// TODO(#39): redirect to /login?next=... when there is no session.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const [user, counts] = await Promise.all([getSessionUser(), getSidebarCounts()]);
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-dvh flex-1">
      <Sidebar user={user} counts={counts} className="hidden md:flex" />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader user={user} counts={counts} className="flex md:hidden" />

        <div className="flex flex-1 flex-col gap-10 px-4 pt-5 md:px-10 md:pt-5.5">
          <div className="hidden md:block">
            <TopBar />
          </div>
          <main className="flex-1">{children}</main>
          <Footer />
        </div>
      </div>
    </div>
  );
}
