import "server-only";
import {
  notificationDataSchemas,
  type AppNotification,
  type NotificationData,
  type NotificationType,
  type NotificationsPage,
  type NotificationsQuery,
} from "@juno/shared";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { emitEvent } from "@/lib/realtime/emit-event";
import { toAppNotification } from "./view";

// The notification service (#142, docs/realtime/events.md "Notifications").
//
// Two kinds of functions:
// - `notify` and `removeNotifications` are called by the other services AFTER
//   their own action was saved (same rule as `emitEvent`, ADR-0003). They never
//   throw: a notification that cannot be saved or sent is logged, and the
//   friend request, message or list change still succeeds.
// - list, mark as read and delete answer the user's own routes and throw like
//   any query, so the route answers 500.
// Every change ends with an event to the user's own room (all their tabs),
// carrying the new unread count, so every badge shows the same number.

const ROW_SELECT = {
  id: true,
  type: true,
  data: true,
  readAt: true,
  createdAt: true,
  actor: { select: { id: true, username: true, name: true, image: true } },
} as const;

/** One notification to create, or to merge into the row with the same key. */
export type NotifyInput<T extends NotificationType = NotificationType> = {
  /** Who sees it. */
  userId: string;
  type: T;
  data: NotificationData<T>;
  /** Who caused it. Users are never notified of their own actions. */
  actorId?: string | null;
  /** See `entityKey` in view.ts. With a key, an existing row is updated and becomes unread again. */
  entityKey?: string | null;
  /**
   * false: saved only, no event. For notifications created before the user
   * has a socket (sign-up, the seed, which has no INTERNAL_API_SECRET): the
   * first page they load already counts it.
   */
  live?: boolean;
};

/**
 * Saves one notification and sends it live to its user. Never throws.
 * @returns The saved notification, or null when nothing was saved.
 */
export async function notify<T extends NotificationType>(input: NotifyInput<T>): Promise<AppNotification | null> {
  const { userId, type, actorId = null, entityKey = null, live = true } = input;
  if (actorId === userId) {
    return null;
  }
  // A wrong `data` is a programming error: refuse it here, not in every client.
  const data = notificationDataSchemas[type].safeParse(input.data);
  if (!data.success) {
    console.error(`notifications: invalid ${type} data`, data.error.issues);
    return null;
  }

  try {
    const values = { type, actorId, data: data.data as Prisma.InputJsonValue };
    const save = () =>
      entityKey
        ? prisma.notification.upsert({
            where: { userId_entityKey: { userId, entityKey } },
            create: { ...values, userId, entityKey },
            // Merged: newest data, unread again, back to the top of the list.
            update: { ...values, readAt: null, createdAt: new Date() },
            select: ROW_SELECT,
          })
        : prisma.notification.create({ data: { ...values, userId }, select: ROW_SELECT });
    // Two upserts of the same new key at the same moment: the second insert
    // hits the unique index (P2002). Once more finds the row and updates it.
    const row = await save().catch((error: unknown) => (isUniqueViolation(error) ? save() : Promise.reject(error)));

    const notification = toAppNotification(row);
    if (notification && live) {
      await emitEvent("notification:new", { notification, unreadCount: await countUnread(userId) }, [userId]);
    }
    return notification;
  } catch (error) {
    console.error(`notifications: ${type} for user ${userId} not saved (${errorName(error)})`);
    return null;
  }
}

/** Several notifications, e.g. one per friend. Never throws. */
export async function notifyAll(inputs: readonly NotifyInput[]): Promise<void> {
  await Promise.all(inputs.map((input) => notify(input)));
}

/**
 * Deletes the notifications whose cause is gone (a cancelled friend request,
 * a movie removed from a list) and tells each user. Never throws.
 */
export async function removeNotifications(where: Prisma.NotificationWhereInput): Promise<void> {
  try {
    const rows = await prisma.notification.findMany({ where, select: { id: true, userId: true } });
    if (rows.length === 0) {
      return;
    }
    await prisma.notification.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
    await Promise.all(
      groupIdsByUser(rows).map(async ([userId, ids]) =>
        emitEvent("notification:deleted", { ids, unreadCount: await countUnread(userId) }, [userId]),
      ),
    );
  } catch (error) {
    console.error(`notifications: cleanup failed (${errorName(error)})`);
  }
}

/**
 * Marks as read the notifications that match, without the user asking (e.g. the
 * conversation was opened). Never throws.
 */
export async function markReadWhere(userId: string, where: Prisma.NotificationWhereInput): Promise<void> {
  try {
    const rows = await prisma.notification.findMany({
      where: { ...where, userId, readAt: null },
      select: { id: true },
    });
    if (rows.length === 0) {
      return;
    }
    const ids = rows.map((row) => row.id);
    await prisma.notification.updateMany({ where: { id: { in: ids }, userId }, data: { readAt: new Date() } });
    await emitEvent("notification:updated", { ids, read: true, unreadCount: await countUnread(userId) }, [userId]);
  } catch (error) {
    console.error(`notifications: mark read failed (${errorName(error)})`);
  }
}

// ---------------------------------------------------------------------------
// The user's own routes (#151). Every query filters on `userId`: a user only
// ever reads or changes their own notifications.
// ---------------------------------------------------------------------------

/** My unread notifications. */
export function countUnread(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

/**
 * My notifications, newest first, `limit` per page.
 * The cursor is the id of the last notification of the previous page. Keyset
 * pagination on (createdAt, id), the same order as the index: a merged row
 * that moves to the top while paging can appear twice, never be lost; clients
 * keep each id once. A cursor that is not mine, or was deleted, ends the list.
 */
export async function listNotifications(userId: string, query: NotificationsQuery): Promise<NotificationsPage> {
  const { limit, cursor } = query;
  let after: Prisma.NotificationWhereInput = {};
  if (cursor !== undefined) {
    const last = await prisma.notification.findFirst({
      where: { id: cursor, userId },
      select: { id: true, createdAt: true },
    });
    if (!last) {
      return { notifications: [], unreadCount: await countUnread(userId), nextCursor: null };
    }
    after = {
      OR: [{ createdAt: { lt: last.createdAt } }, { createdAt: last.createdAt, id: { lt: last.id } }],
    };
  }

  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, ...after },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: ROW_SELECT,
    }),
    countUnread(userId),
  ]);
  const page = rows.slice(0, limit);
  return {
    notifications: page.map(toAppNotification).filter((n): n is AppNotification => n !== null),
    unreadCount,
    nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
  };
}

/**
 * Marks one of my notifications as read, or unread again (update).
 * @returns The notification, or null when it does not exist or is not mine (404).
 */
export async function setNotificationRead(
  userId: string,
  id: number,
  read: boolean,
): Promise<AppNotification | null> {
  const { count } = await prisma.notification.updateMany({
    // Only when it changes: reading twice keeps the first readAt.
    where: { id, userId, readAt: read ? null : { not: null } },
    data: { readAt: read ? new Date() : null },
  });
  const row = await prisma.notification.findFirst({ where: { id, userId }, select: ROW_SELECT });
  if (!row) {
    return null;
  }
  if (count > 0) {
    await emitEvent("notification:updated", { ids: [id], read, unreadCount: await countUnread(userId) }, [userId]);
  }
  return toAppNotification(row);
}

/** Marks all my notifications as read. @returns How many changed. */
export async function markAllNotificationsRead(userId: string): Promise<number> {
  const { count } = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (count > 0) {
    await emitEvent("notification:updated", { ids: "all", read: true, unreadCount: await countUnread(userId) }, [userId]);
  }
  return count;
}

/** Deletes one of my notifications. @returns false when it does not exist or is not mine (404). */
export async function deleteNotification(userId: string, id: number): Promise<boolean> {
  const { count } = await prisma.notification.deleteMany({ where: { id, userId } });
  if (count === 0) {
    return false;
  }
  await emitEvent("notification:deleted", { ids: [id], unreadCount: await countUnread(userId) }, [userId]);
  return true;
}

function groupIdsByUser(rows: readonly { id: number; userId: string }[]): [string, number[]][] {
  const byUser = new Map<string, number[]>();
  for (const { id, userId } of rows) {
    byUser.set(userId, [...(byUser.get(userId) ?? []), id]);
  }
  return [...byUser];
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

// Only the error's name in the log: a Prisma message can contain row data.
function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}
