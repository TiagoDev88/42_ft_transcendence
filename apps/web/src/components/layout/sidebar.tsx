import Image from "next/image";
import Link from "next/link";

import type { SessionUser, SidebarCounts } from "@/lib/api/session";
import { cn } from "@/lib/utils";

import { MainNav } from "./main-nav";
import { UserCard } from "./user-card";

// Desktop sidebar (768 px and up). On mobile the same content opens in a drawer.
export function Sidebar({
  user,
  counts,
  className,
}: {
  user: SessionUser;
  counts: SidebarCounts;
  className?: string;
}) {
  return (
    <aside
      className={cn(
        "sticky top-0 h-dvh w-sidebar shrink-0 flex-col gap-6 overflow-y-auto border-r border-border bg-surface-alt px-3.5 pt-5 pb-4",
        className,
      )}
    >
      <Link href="/" aria-label="JUNO, go to Overview" className="flex px-2 py-0.5">
        <Image src="/brand/juno-logo-dark.svg" alt="" width={100} height={36} loading="eager" />
      </Link>

      <MainNav counts={counts} />

      <div className="mt-auto">
        <UserCard user={user} />
      </div>
    </aside>
  );
}
