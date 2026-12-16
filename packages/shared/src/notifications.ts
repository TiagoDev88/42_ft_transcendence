import * as z from "zod";

// Notification system (bonus #142). Contract: docs/realtime/events.md,
// "Notifications". The database keeps a small `data` object per type; the
// actor (who caused it) is read from the user table when the list is read, so
// a renamed friend shows their current name. Clients build the sentence from
// `type` and `data` and render it as text, never as HTML.

/** Every kind of notification. Same values as the `notification_type` enum in Postgres. */
export const notificationTypeSchema = z.enum([
  "welcome",
  "friend_request",
  "friend_accepted",
  "friend_removed",
  "message",
  "friend_activity",
  "account",
]);

export type NotificationType = z.infer<typeof notificationTypeSchema>;

/** Actions on my own account that notify me (a security trail, also for my other sessions). */
export const accountActionSchema = z.enum([
  "password_changed",
  "profile_updated",
  "avatar_updated",
  "avatar_removed",
  "api_key_created",
  "api_key_revoked",
  "intra42_linked",
]);

export type AccountAction = z.infer<typeof accountActionSchema>;

const notificationActorSchema = z.strictObject({
  id: z.uuid(),
  username: z.string(),
  name: z.string(),
  image: z.string().nullable(),
});

const notificationMovieSchema = z.strictObject({
  tmdbId: z.int().positive(),
  title: z.string(),
  posterPath: z.string().nullable(),
});

/** The `data` column of each type, validated when written and when read. */
export const notificationDataSchemas = {
  welcome: z.strictObject({}),
  friend_request: z.strictObject({ requestId: z.int().positive() }),
  friend_accepted: z.strictObject({}),
  friend_removed: z.strictObject({}),
  // How many messages from this friend are unread: one notification per conversation.
  message: z.strictObject({ count: z.int().positive() }),
  friend_activity: z.union([
    z.strictObject({
      kind: z.literal("list"),
      status: z.enum(["to_be_watched", "watching", "dropped"]),
      movie: notificationMovieSchema,
    }),
    z.strictObject({ kind: z.literal("watched"), movie: notificationMovieSchema }),
    z.strictObject({
      kind: z.literal("rating"),
      rating: z.int().min(1).max(5),
      movie: notificationMovieSchema,
    }),
  ]),
  account: z.strictObject({
    action: accountActionSchema,
    // The API key's name, for api_key_created.
    name: z.string().max(100).optional(),
  }),
} as const satisfies Record<NotificationType, z.ZodType>;

export type NotificationData<T extends NotificationType> = z.infer<(typeof notificationDataSchemas)[T]>;

const notificationBase = {
  id: z.int().positive(),
  // Null for notifications about my own account.
  actor: notificationActorSchema.nullable(),
  readAt: z.iso.datetime().nullable(),
  // The time of the latest event it describes (a new message updates it).
  createdAt: z.iso.datetime(),
};

/** One notification as the routes and the `notification:new` event return it. */
export const notificationSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...notificationBase, type: z.literal("welcome"), data: notificationDataSchemas.welcome }),
  z.strictObject({ ...notificationBase, type: z.literal("friend_request"), data: notificationDataSchemas.friend_request }),
  z.strictObject({ ...notificationBase, type: z.literal("friend_accepted"), data: notificationDataSchemas.friend_accepted }),
  z.strictObject({ ...notificationBase, type: z.literal("friend_removed"), data: notificationDataSchemas.friend_removed }),
  z.strictObject({ ...notificationBase, type: z.literal("message"), data: notificationDataSchemas.message }),
  z.strictObject({ ...notificationBase, type: z.literal("friend_activity"), data: notificationDataSchemas.friend_activity }),
  z.strictObject({ ...notificationBase, type: z.literal("account"), data: notificationDataSchemas.account }),
]);

// Not `Notification`: that name is the browser's Notification API in the web app.
export type AppNotification = z.infer<typeof notificationSchema>;

/** GET /api/notifications. */
export type NotificationsPage = {
  notifications: AppNotification[];
  unreadCount: number;
  // Id of the last notification of this page; null when there is no next page.
  nextCursor: number | null;
};

const positiveIntegerQuerySchema = z
  .string()
  .regex(/^[1-9]\d*$/, { error: "Must be a positive whole number" })
  .transform(Number)
  .pipe(z.int().positive());

export const notificationsQuerySchema = z
  .strictObject({
    limit: z
      .string()
      .regex(/^[1-9]\d*$/, { error: "Must be a whole number from 1 to 50" })
      .transform(Number)
      .pipe(z.int().min(1).max(50))
      .optional(),
    cursor: positiveIntegerQuerySchema.optional(),
  })
  .transform(({ limit, cursor }) => ({ limit: limit ?? 20, cursor }));

export type NotificationsQuery = z.output<typeof notificationsQuerySchema>;

/** The `[id]` path segment of /api/notifications/[id]. */
export const notificationIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, { error: "Invalid notification ID" })
  .transform(Number)
  .pipe(z.int().positive().max(2_147_483_647));

/** PATCH /api/notifications/[id]: mark as read, or back to unread. */
export const updateNotificationSchema = z.strictObject({ read: z.boolean() });

// ---------------------------------------------------------------------------
// Socket events. Each one carries my unread count, so every tab shows the
// same badge without asking the server again.
// ---------------------------------------------------------------------------

/** `notification:new`: a notification was created, or an existing one was brought back (same id). */
export const notificationNewSchema = z.strictObject({
  notification: notificationSchema,
  unreadCount: z.int().nonnegative(),
});

/** `notification:updated`: notifications marked as read or unread; `ids: "all"` after "mark all as read". */
export const notificationUpdatedSchema = z.strictObject({
  ids: z.union([z.array(z.int().positive()), z.literal("all")]),
  read: z.boolean(),
  unreadCount: z.int().nonnegative(),
});

/** `notification:deleted`: deleted by the user, or removed because their cause is gone. */
export const notificationDeletedSchema = z.strictObject({
  ids: z.array(z.int().positive()),
  unreadCount: z.int().nonnegative(),
});

export type NotificationNew = z.infer<typeof notificationNewSchema>;
export type NotificationUpdated = z.infer<typeof notificationUpdatedSchema>;
export type NotificationDeleted = z.infer<typeof notificationDeletedSchema>;
