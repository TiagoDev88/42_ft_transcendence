// Contracts shared by apps/web and apps/realtime.
// Keep this package dependency-free until the team picks the validation
// library (#36). Changes here affect both services: Tech Lead review required.

// Web routes contract (#160): docs/api/web_routes.md
export * from "./http.js";
export * from "./lists.js";
export * from "./movies.js";

/** Path where Socket.io is served, behind nginx, on the same origin as the web app. */
export const SOCKET_PATH = "/socket.io/";

/** Shape returned by every service's health endpoints. */
export type HealthStatus = {
  status: "ok" | "error";
  service: "web" | "realtime";
  checks?: Record<string, "ok" | "error">;
};

export type EventUser = {
  id: string;
  username: string;
  name: string;
  image: string | null;
};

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

export type ChatMessage = {
  id: number;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: string;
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
  "app:error": (payload: AppError) => void;
};
