import type { ServerToClientEvents } from "@juno/shared";
import type { Socket } from "socket.io";
import type { Config } from "./config.js";

export type SessionUser = {
  id: string;
  username: string;
  name: string;
};

type ClientToServerEvents = Record<string, (...args: never[]) => void>;
type InterServerEvents = Record<string, (...args: never[]) => void>;

export type SocketData = {
  user: SessionUser;
};

export type RealtimeSocket = Socket<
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

export const INTERNAL_API_SECRET_HEADER = "x-internal-api-secret";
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

  if (!isSessionUser(payload)) {
    throw new SessionValidationError(
      "unavailable",
      "Web session endpoint returned an invalid user",
    );
  }

  return payload;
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

function isSessionUser(value: unknown): value is SessionUser {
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
