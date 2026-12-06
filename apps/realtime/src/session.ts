import {
  friendUserIdSchema,
  INTERNAL_API_SECRET_HEADER,
  type ServerToClientEvents,
} from "@juno/shared";
import type { Server, Socket } from "socket.io";
import type { Config } from "./config.js";

export type SessionUser = {
  id: string;
  username: string;
  name: string;
  friendIds: string[] | null;
};

type SessionIdentity = Pick<SessionUser, "id" | "username" | "name">;

export type ClientToServerEvents = Record<string, (...args: never[]) => void>;
export type InterServerEvents = Record<string, (...args: never[]) => void>;

export type SocketData = {
  user: SessionUser;
};

export type RealtimeSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export type RealtimeServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

type SessionHandshakeSocket = {
  handshake: { headers: { cookie?: string } };
  data: { user?: SessionUser };
};

type SessionConfig = Pick<Config, "webInternalUrl" | "internalApiSecret">;

const SESSION_VALIDATION_TIMEOUT_MS = 2_000;

export class SessionValidationError extends Error {
  constructor(
    readonly code: "unauthorized" | "unavailable",
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "SessionValidationError";
  }
}

export async function fetchSessionUser(
  cookie: string | undefined,
  config: SessionConfig,
  fetcher: typeof fetch = fetch,
): Promise<SessionUser> {
  if (!cookie) {
    throw new SessionValidationError("unauthorized", "Session cookie is missing");
  }

  let response: Response;
  try {
    response = await fetcher(new URL("/internal/session", config.webInternalUrl), {
      method: "GET",
      headers: {
        cookie,
        [INTERNAL_API_SECRET_HEADER]: config.internalApiSecret,
      },
      signal: AbortSignal.timeout(SESSION_VALIDATION_TIMEOUT_MS),
    });
  } catch (error) {
    throw new SessionValidationError(
      "unavailable",
      "Web session validation request failed",
      { cause: error },
    );
  }

  if (response.status === 401) {
    throw new SessionValidationError("unauthorized", "Web rejected the session");
  }
  if (!response.ok) {
    throw new SessionValidationError(
      "unavailable",
      `Web session endpoint returned ${response.status}`,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    throw new SessionValidationError(
      "unavailable",
      "Web session endpoint returned invalid JSON",
      { cause: error },
    );
  }

  if (!isSessionIdentity(payload)) {
    throw new SessionValidationError(
      "unavailable",
      "Web session endpoint returned an invalid user",
    );
  }

  const friendIds = await fetchFriendIds(cookie, payload.id, config, fetcher);
  return { ...payload, friendIds };
}

async function fetchFriendIds(
  cookie: string,
  userId: string,
  config: SessionConfig,
  fetcher: typeof fetch,
): Promise<string[] | null> {
  let response: Response;
  try {
    response = await fetcher(new URL("/api/me/friends", config.webInternalUrl), {
      method: "GET",
      headers: { cookie },
      signal: AbortSignal.timeout(SESSION_VALIDATION_TIMEOUT_MS),
    });
  } catch (error) {
    console.error(
      `Web friends request failed for userId=${userId}; presence will have no initial friend list:`,
      error,
    );
    return null;
  }

  if (response.status === 401) {
    throw new SessionValidationError("unauthorized", "Web rejected the session");
  }
  if (!response.ok) {
    console.error(
      `Web friends endpoint returned ${response.status} for userId=${userId}; presence will have no initial friend list`,
    );
    return null;
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    console.error(
      `Web friends endpoint returned invalid JSON for userId=${userId}; presence will have no initial friend list:`,
      error,
    );
    return null;
  }

  const friendIds = parseFriendIds(payload);
  if (!friendIds) {
    console.error(
      `Web friends endpoint returned an invalid response for userId=${userId}; presence will have no initial friend list`,
    );
    return null;
  }
  return friendIds;
}

function parseFriendIds(value: unknown): string[] | null {
  if (typeof value !== "object" || value === null || !("friends" in value)) {
    return null;
  }
  const { friends } = value;
  if (!Array.isArray(friends)) {
    return null;
  }

  const friendIds: string[] = [];
  for (const friend of friends) {
    if (typeof friend !== "object" || friend === null || !("id" in friend)) {
      return null;
    }
    const result = friendUserIdSchema.safeParse(friend.id);
    if (!result.success) {
      return null;
    }
    friendIds.push(result.data);
  }
  return [...new Set(friendIds)];
}

export function createSessionMiddleware(
  config: SessionConfig,
  fetcher: typeof fetch = fetch,
) {
  return async (socket: SessionHandshakeSocket, next: (error?: Error) => void): Promise<void> => {
    try {
      socket.data.user = await fetchSessionUser(
        socket.handshake.headers.cookie,
        config,
        fetcher,
      );
      next();
    } catch (error) {
      if (error instanceof SessionValidationError) {
        if (error.code === "unavailable") {
          console.error("Web session validation is unavailable:", error);
        }
        next(new Error(error.code));
        return;
      }

      console.error("Unexpected error while validating the socket session:", error);
      next(new Error("unavailable"));
    }
  };
}

function isSessionIdentity(value: unknown): value is SessionIdentity {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const user = value as Record<string, unknown>;
  return (
    typeof user.id === "string" &&
    typeof user.username === "string" &&
    typeof user.name === "string"
  );
}
