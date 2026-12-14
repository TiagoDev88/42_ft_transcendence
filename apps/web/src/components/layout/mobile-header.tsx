"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Menu, Plus, Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { NotificationBell } from "@/components/features/notification-bell";
import { buttonVariants } from "@/components/ui/button";
import { IconButton, iconButtonVariants } from "@/components/ui/icon-button";
import type { SessionUser, SidebarCounts } from "@/lib/api/session";
import { cn } from "@/lib/utils";

import { MainNav } from "./main-nav";
import { UserCard } from "./user-card";

// Mobile header (below 768 px). The menu button opens the sidebar as a drawer.
// Radix Dialog keeps the focus inside the drawer, and Esc closes it (D-3).
export function MobileHeader({
  user,
  counts,
  unreadNotifications,
  className,
}: {
  user: SessionUser;
  counts: SidebarCounts;
  unreadNotifications: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header
      className={cn(
        "sticky top-0 z-20 h-15 items-center gap-2 border-b border-border bg-surface-alt px-3",
        className,
      )}
    >
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <IconButton aria-label="Open menu" size="touch" className="text-text">
            <Menu aria-hidden="true" size={24} strokeWidth={1.5} />
          </IconButton>
        </Dialog.Trigger>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-overlay" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-40 flex w-76 max-w-[calc(100vw-3rem)] flex-col gap-4.5 overflow-y-auto border-r border-border-strong bg-surface-alt px-3 pt-3.5 pb-4.5 shadow-overlay"
          >
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <div className="flex items-center pl-1.5">
              <Image src="/brand/juno-logo-dark.svg" alt="JUNO" width={89} height={32} />
              <Dialog.Close asChild>
                <IconButton aria-label="Close menu" size="touch" className="ml-auto">
                  <X aria-hidden="true" size={20} strokeWidth={2} />
                </IconButton>
              </Dialog.Close>
            </div>

            <MainNav counts={counts} variant="drawer" onNavigate={close} />

            <Link href="/discover" onClick={close} className={buttonVariants({ size: "lg" })}>
              <Plus aria-hidden="true" size={16} strokeWidth={2} />
              Add movie
            </Link>

            <div className="mt-auto">
              <UserCard user={user} onNavigate={close} />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Link href="/" aria-label="JUNO, go to Overview" className="flex">
        <Image src="/brand/juno-logo-dark.svg" alt="" width={84} height={30} loading="eager" />
      </Link>

      <Link
        href="/discover"
        aria-label="Search"
        className={iconButtonVariants({ size: "touch", className: "ml-auto" })}
      >
        <Search aria-hidden="true" size={20} strokeWidth={1.5} />
      </Link>
      {/* Notification system (bonus #142). */}
      <NotificationBell initialUnread={unreadNotifications} size="touch" variant="ghost" />
    </header>
  );
}
