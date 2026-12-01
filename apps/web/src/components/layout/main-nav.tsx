"use client";

import {
  Activity,
  Bookmark,
  CircleCheck,
  CircleOff,
  CirclePlay,
  Compass,
  LayoutGrid,
  MessageCircle,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { listStatusLabel, type ListStatus } from "@/components/ui/status-badge";
import type { SidebarCounts } from "@/lib/api/session";
import { cn } from "@/lib/utils";

// Sidebar items, as in docs/frontend/screens.md (Navigation) and the design.
type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  count?: (c: SidebarCounts) => number;
  // "new": something waits for the user (amber badge). "total": plain number.
  countKind?: "new" | "total";
  // Words read after the number by screen readers.
  countLabel?: string;
};

// The ?tab= value of /lists for each list.
export const listTab: Record<ListStatus, string> = {
  watching: "watching",
  to_be_watched: "to-be-watched",
  watched: "watched",
  dropped: "dropped",
};

const listIcons: Record<ListStatus, LucideIcon> = {
  watching: CirclePlay,
  to_be_watched: Bookmark,
  watched: CircleCheck,
  dropped: CircleOff,
};

const listOrder: ListStatus[] = ["watching", "to_be_watched", "watched", "dropped"];

const groups: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { key: "overview", label: "Overview", href: "/", icon: LayoutGrid },
      { key: "discover", label: "Discover", href: "/discover", icon: Compass },
      { key: "activity", label: "Activity", href: "/activity", icon: Activity },
      {
        key: "friends",
        label: "Friends",
        href: "/friends",
        icon: Users,
        count: (c) => c.friendRequests,
        countKind: "new",
        countLabel: "pending requests",
      },
      {
        key: "chat",
        label: "Messages",
        href: "/chat",
        icon: MessageCircle,
        count: (c) => c.unreadMessages,
        countKind: "new",
        countLabel: "unread messages",
      },
    ],
  },
  {
    label: "My lists",
    items: listOrder.map((status) => ({
      key: `list-${status}`,
      label: listStatusLabel[status],
      href: `/lists?tab=${listTab[status]}`,
      icon: listIcons[status],
      count: (c: SidebarCounts) => c.lists[status],
      countKind: "total" as const,
      countLabel: "movies",
    })),
  },
];

function activeKey(pathname: string, tab: string | null): string | null {
  if (pathname === "/") return "overview";
  if (pathname.startsWith("/lists")) {
    const status = listOrder.find((s) => listTab[s] === tab) ?? "watching";
    return `list-${status}`;
  }
  for (const key of ["discover", "activity", "friends", "chat"]) {
    if (pathname === `/${key}` || pathname.startsWith(`/${key}/`)) return key;
  }
  return null;
}

type MainNavProps = {
  counts: SidebarCounts;
  // "sidebar": desktop. "drawer": mobile menu, with bigger touch targets.
  variant?: "sidebar" | "drawer";
  // Called after a link is clicked, so the mobile drawer can close.
  onNavigate?: () => void;
};

function NavList({ counts, variant = "sidebar", onNavigate, active }: MainNavProps & { active: string | null }) {
  return (
    <div className="flex flex-col gap-6">
      {groups.map((group, i) => (
        <div key={group.label ?? i} className="flex flex-col gap-0.5">
          {group.label && <span className="label-overline px-3 pb-1.5">{group.label}</span>}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const isActive = item.key === active;
              const count = item.count?.(counts);
              const Icon = item.icon;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-md border px-3 font-medium transition-colors",
                      variant === "drawer" ? "min-h-11 text-md" : "py-2 text-base",
                      isActive
                        ? "border-border-strong bg-surface-raised text-text hover:text-text"
                        : "border-transparent text-text-muted hover:bg-surface-raised hover:text-text",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      size={20}
                      strokeWidth={1.5}
                      className={isActive ? "text-accent" : undefined}
                    />
                    {item.label}
                    {count ? (
                      item.countKind === "new" ? (
                        <Badge variant="accent" className="ml-auto">
                          {count}
                          <span className="sr-only"> {item.countLabel}</span>
                        </Badge>
                      ) : (
                        <span className="ml-auto text-xs text-text-subtle tabular-nums">
                          {count}
                          <span className="sr-only"> {item.countLabel}</span>
                        </span>
                      )
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ActiveNavList(props: MainNavProps) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  return <NavList {...props} active={activeKey(pathname, tab)} />;
}

// useSearchParams needs a Suspense boundary. While it loads, the same links
// are shown without the active state, so nothing moves.
export function MainNav(props: MainNavProps) {
  return (
    <nav aria-label="Main navigation">
      <Suspense fallback={<NavList {...props} active={null} />}>
        <ActiveNavList {...props} />
      </Suspense>
    </nav>
  );
}
