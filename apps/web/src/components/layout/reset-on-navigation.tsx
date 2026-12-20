"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

// With cacheComponents, Next.js keeps the pages we left hidden (React
// <Activity>) with their state, and shows that state again when we come back:
// useState(prop) components then show the data of the first visit until F5.
// bfcacheId changes on every new navigation (a link, router.push) and stays the
// same on Back/Forward and router.refresh(), so this key starts the page again
// with the server's fresh data, and Back still restores it as it was.
// Next.js docs: guides/preserving-ui-state.md, use-router.md#bfcacheid.
export function ResetOnNavigation({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
