"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import { Badge } from "./badge";

export type LinkTab = {
  href: string;
  label: string;
  active: boolean;
  // Number next to the label, e.g. movies in a list.
  count?: number;
  // Words read after the number by screen readers ("movies").
  countLabel?: string;
};

// Tabs that are pages (#92: /lists?tab=…, later the profile). Each tab is a
// link, so the URL says which one is open and Back works; the open one has
// aria-current="page". On phones the row scrolls sideways and the open tab
// is scrolled into view. "relative" keeps the sr-only labels (absolute)
// inside the scrolling row; without it they widen the page on phones.
export function LinkTabs({ label, tabs, className }: { label: string; tabs: LinkTab[]; className?: string }) {
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);

  return (
    <nav aria-label={label} className={cn("relative -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0", className)}>
      <ul className="flex min-w-max gap-1 border-b border-border">
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              ref={tab.active ? activeRef : undefined}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "-mb-px flex h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
                tab.active
                  ? "border-accent text-text"
                  : "border-transparent text-text-muted hover:border-border-strong hover:text-text",
              )}
            >
              {tab.label}
              {tab.count !== undefined && (
                <Badge variant={tab.active ? "accent" : "neutral"}>
                  {tab.count}
                  {tab.countLabel && <span className="sr-only"> {tab.countLabel}</span>}
                </Badge>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
