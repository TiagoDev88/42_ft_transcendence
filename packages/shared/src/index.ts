// Contracts shared by apps/web and apps/realtime.
import { z } from "zod";

// Changes here affect both services: Tech Lead review required.

import type { ChatMessage } from "./chat.js";
import type { FriendProfile } from "./friends.js";
import {
  notificationDeletedSchema,
  notificationNewSchema,
  notificationUpdatedSchema,
  type NotificationDeleted,
  type NotificationNew,
  type NotificationUpdated,
} from "./notifications.js";

export * from "./auth.js";
export * from "./activity.js";
export * from "./chat.js";
export * from "./errors.js";
export * from "./friends.js";
export * from "./users.js";
export * from "./api-keys.js";

// Notification system (bonus #142): docs/realtime/events.md, "Notifications"
export * from "./notifications.js";

// Web routes contract (#160): docs/api/web_routes.md
export * from "./http.js";
export * from "./lists.js";
export * from "./movies.js";
export * from "./catalog.js";
export * from "./stats.js";

// Public API contract (#47): docs/api/public_api_routes.md
export * from "./public-api.js";

/** Path where Socket.io is served, behind nginx, on the same origin as the web app. */
export const SOCKET_PATH = "/socket.io/";

/** Shape returned by every service's health endpoints. */
export type HealthStatus = {
  status: "ok" | "error";
  service: "web" | "realtime";
  checks?: Record<string, "ok" | "error">;
};

export type EventUser = FriendProfile;

export type SessionReady = Pick<EventUser, "username" | "name"> & {
  userId: string;
};

export type PresenceUpdate = {
  userId: string;
  online: boolean;
};

export type ActivityMovie = {
  tmdbId: number;
  title: string;
  posterPath: string | null;
};

type ActivityBase = {
  id: string;
  actor: EventUser;
  movie: ActivityMovie;
  createdAt: string;
};

export type Activity = ActivityBase &
  (
    | { kind: "list"; status: "to_be_watched" | "watching" | "dropped" }
    | { kind: "watched"; status: "watched" }
    | { kind: "rating"; rating: 1 | 2 | 3 | 4 | 5 }
  );

export type ActivityFeedResponse = {
  activities: Activity[];
};

export type FriendRequest = {
  requestId: number;
  from: EventUser;
  createdAt: string;
};

export type FriendAccepted = {
  friend: EventUser;
};

export type FriendRemoved = {
  userId: string;
};

export type AppError = {
  message: string;
};

export type ServerToClientEvents = {
  "session:ready": (payload: SessionReady) => void;
  "presence:update": (payload: PresenceUpdate) => void;
  "activity:new": (payload: Activity) => void;
  "chat:message": (payload: ChatMessage) => void;
  "friend:request": (payload: FriendRequest) => void;
  "friend:accepted": (payload: FriendAccepted) => void;
  "friend:removed": (payload: FriendRemoved) => void;
  "notification:new": (payload: NotificationNew) => void;
  "notification:updated": (payload: NotificationUpdated) => void;
  "notification:deleted": (payload: NotificationDeleted) => void;
  "app:error": (payload: AppError) => void;
};

export type InternalEventName = Exclude<keyof ServerToClientEvents, "session:ready">;

export type InternalEventPayload<K extends InternalEventName> =
  K extends InternalEventName ? Parameters<ServerToClientEvents[K]>[0] : never;

export const INTERNAL_API_SECRET_HEADER = "x-internal-api-secret";

const uuidSchema = z.string().uuid();
const dateTimeSchema = z.string().datetime();
const eventUserSchema = z.object({
  id: uuidSchema,
  username: z.string(),
  name: z.string(),
  image: z.string().nullable(),
}).strict();
const activityMovieSchema = z.object({
  tmdbId: z.number().int().positive(),
  title: z.string(),
  posterPath: z.string().nullable(),
}).strict();

export const internalEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("presence:update"),
    payload: z.object({ userId: uuidSchema, online: z.boolean() }).strict(),
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("activity:new"),
    payload: z.object({
      id: z.string(),
      actor: eventUserSchema,
      movie: activityMovieSchema,
      kind: z.literal("list"),
      status: z.enum(["to_be_watched", "watching", "dropped"]),
      createdAt: dateTimeSchema,
    }).strict().or(z.object({
      id: z.string(),
      actor: eventUserSchema,
      movie: activityMovieSchema,
      kind: z.literal("watched"),
      status: z.literal("watched"),
      createdAt: dateTimeSchema,
    }).strict()).or(z.object({
      id: z.string(),
      actor: eventUserSchema,
      movie: activityMovieSchema,
      kind: z.literal("rating"),
      rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
      createdAt: dateTimeSchema,
    }).strict()),
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("chat:message"),
    payload: z.object({
      id: z.number().int().positive(),
      senderId: uuidSchema,
      receiverId: uuidSchema,
      content: z.string(),
      createdAt: dateTimeSchema,
    }).strict(),
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("friend:request"),
    payload: z.object({
      requestId: z.number().int().positive(),
      from: eventUserSchema,
      createdAt: dateTimeSchema,
    }).strict(),
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("friend:accepted"),
    payload: z.object({ friend: eventUserSchema }).strict(),
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("friend:removed"),
    payload: z.object({ userId: uuidSchema }).strict(),
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("notification:new"),
    payload: notificationNewSchema,
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("notification:updated"),
    payload: notificationUpdatedSchema,
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("notification:deleted"),
    payload: notificationDeletedSchema,
    recipients: z.array(uuidSchema),
  }).strict(),
  z.object({
    type: z.literal("app:error"),
    payload: z.object({ message: z.string() }).strict(),
    recipients: z.array(uuidSchema),
  }).strict(),
]);

export type InternalEvent = z.infer<typeof internalEventSchema>;
