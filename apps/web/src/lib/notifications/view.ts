import {
  notificationSchema,
  type Activity,
  type AppNotification,
  type NotificationData,
} from "@juno/shared";

// Pure helpers of the notification system (#142): entity keys and the shape
// the routes and events return. No database and no `server-only`, so the unit
// tests check them against the shared contract.

/**
 * What a notification is about. One row per key and user (unique index): a
 * repeated cause updates its row, and a cause that disappears deletes its rows
 * by key. Keys never contain user input, only ids.
 */
export const entityKey = {
  /** A pending friend request; removed when it is accepted, declined or cancelled. */
  friendRequest: (requestId: number) => `friend_request:${requestId}`,
  /** My friendship with `otherId`: accepted, then removed, reuse the same row. */
  friendship: (otherId: string) => `friendship:${otherId}`,
  /** Unread messages from `senderId`: one row per conversation, not per message. */
  conversation: (senderId: string) => `conversation:${senderId}`,
  /** The latest thing `actorId` did with a movie: a newer action replaces the older one. */
  activity: (actorId: string, tmdbId: number) => `activity:${actorId}:${tmdbId}`,
} as const;

/** A notification row with its actor, as the service reads it. */
export type NotificationRow = {
  id: number;
  type: string;
  data: unknown;
  readAt: Date | null;
  createdAt: Date;
  actor: { id: string; username: string | null; name: string; image: string | null } | null;
};

/**
 * The row as the contract shows it, or null when it does not pass the shared
 * schema (a row written by an older version): it is left out of the list
 * rather than sent to a client that cannot show it.
 */
export function toAppNotification(row: NotificationRow): AppNotification | null {
  const parsed = notificationSchema.safeParse({
    id: row.id,
    type: row.type,
    actor: row.actor && { ...row.actor, username: row.actor.username ?? row.actor.name },
    data: row.data,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  });
  return parsed.success ? parsed.data : null;
}

/** The `data` of a friend's activity notification, from the `activity:new` payload. */
export function activityData(activity: Activity): NotificationData<"friend_activity"> {
  const { movie } = activity;
  switch (activity.kind) {
    case "list":
      return { kind: "list", status: activity.status, movie };
    case "watched":
      return { kind: "watched", movie };
    case "rating":
      return { kind: "rating", rating: activity.rating, movie };
  }
}
