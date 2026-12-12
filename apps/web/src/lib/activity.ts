import type { Activity } from "@juno/shared";

// Pure helpers of the friends' activity feed (#100): no React, no fetch.

// Adds activities to a feed: one entry per id (a live event and the catch-up
// after a reconnection can bring the same one), newest first, at most `limit`.
// The id names the saved version of a row (docs/realtime/events.md), so a
// movie moved twice shows twice, and the same change never does.
export function mergeActivities(current: Activity[], incoming: Activity[], limit: number): Activity[] {
  const byId = new Map(current.map((a) => [a.id, a]));
  for (const a of incoming) byId.set(a.id, a);
  return [...byId.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
    .slice(0, limit);
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

// "just now", "5m ago", "3h ago", "2d ago", then the date ("2 Dec").
export function timeAgo(iso: string, now: number): string {
  const elapsed = Math.max(0, now - Date.parse(iso));
  if (elapsed < MINUTE) return "just now";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h ago`;
  if (elapsed < 7 * DAY) return `${Math.floor(elapsed / DAY)}d ago`;
  return shortDate.format(new Date(iso));
}
