"use client";

import type { Activity, ActivityFeedResponse } from "@juno/shared";
import { Star } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";

import { PresenceAvatar } from "@/components/features/presence";
import { listStatusLabel } from "@/components/ui/status-badge";
import { mergeActivities, timeAgo } from "@/lib/activity";
import { useSocketEvent } from "@/lib/realtime/socket-provider";

// The catch-up asks for up to this many activities since the newest one shown.
const CATCH_UP_LIMIT = 50;

type ActivityFeedProps = {
  // The feed as the server rendered it, newest first.
  initial: Activity[];
  // How many stay on screen: 5 on the Overview, more on /activity.
  limit: number;
  // Shown while the feed is empty.
  empty: ReactNode;
  label?: string;
};

// Friends' activity, live (#100): new items from `activity:new` go on top
// without a reload. Every time the socket connects (the first time too: the
// page was rendered before it), the activities since the newest one shown
// are fetched, so nothing done while we were offline is lost; ids keep each
// one once (mergeActivities).
export function ActivityFeed({ initial, limit, empty, label = "Friends' activity" }: ActivityFeedProps) {
  const [activities, setActivities] = useState(initial);

  useSocketEvent("activity:new", (activity) => {
    setActivities((current) => mergeActivities(current, [activity], limit));
  });

  useSocketEvent("connect", async () => {
    const since = activities[0]?.createdAt;
    const query = new URLSearchParams({ limit: String(CATCH_UP_LIMIT), ...(since && { since }) });
    try {
      const response = await fetch(`/api/activity?${query}`, { cache: "no-store" });
      if (!response.ok) return;
      const { activities: missed } = (await response.json()) as ActivityFeedResponse;
      setActivities((current) => mergeActivities(current, missed, limit));
    } catch {
      // Offline again: the next connection tries once more.
    }
  });

  if (activities.length === 0) return <>{empty}</>;

  return (
    <ul aria-label={label} aria-live="polite" className="flex flex-col divide-y divide-border">
      {activities.map((activity) => (
        <li key={activity.id}>
          <ActivityItem activity={activity} />
        </li>
      ))}
    </ul>
  );
}

// One line of the feed: avatar with the online dot, "{friend} {did} {movie}", and when.
export function ActivityItem({ activity }: { activity: Activity }) {
  const { actor, movie } = activity;
  const friend = (
    <Link href={`/users/${actor.username}`} className="font-medium text-text hover:underline">
      {actor.name}
    </Link>
  );
  const title = (
    <Link href={`/movies/${movie.tmdbId}`} className="font-medium text-text hover:underline">
      {movie.title}
    </Link>
  );

  return (
    <article className="flex items-start gap-3 py-3">
      <PresenceAvatar userId={actor.id} name={actor.name} src={actor.image} size="sm" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm text-text-muted">
          {activity.kind === "list" && (
            <>
              {friend} added {title} to {listStatusLabel[activity.status]}
            </>
          )}
          {activity.kind === "watched" && (
            <>
              {friend} watched {title}
            </>
          )}
          {activity.kind === "rating" && (
            <>
              {friend} rated {title}{" "}
              <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-accent">
                <Star aria-hidden="true" size={12} strokeWidth={1.5} className="fill-current" />
                {activity.rating}
                <span className="sr-only"> out of 5</span>
              </span>
            </>
          )}
        </p>
        <RelativeTime iso={activity.createdAt} />
      </div>
    </article>
  );
}

// The clock of every RelativeTime: one timer, ticking once a minute while any
// is on screen. Read in the browser only: the server could build the page
// ahead of time and freeze the time (same reason as Today).
let now = 0;
const clock = {
  subscribe(onTick: () => void) {
    const id = setInterval(() => {
      now = Date.now();
      onTick();
    }, 60_000);
    return () => clearInterval(id);
  },
  read: () => now || (now = Date.now()),
};

export function RelativeTime({ iso }: { iso: string }) {
  const current = useSyncExternalStore(clock.subscribe, clock.read, () => null);
  return (
    <time dateTime={iso} className="text-xs text-text-subtle">
      {current === null ? " " : timeAgo(iso, current)}
    </time>
  );
}
