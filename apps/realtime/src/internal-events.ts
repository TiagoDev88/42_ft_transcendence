import { timingSafeEqual } from "node:crypto";
import express, { type RequestHandler, Router } from "express";
import {
  INTERNAL_API_SECRET_HEADER,
  internalEventSchema,
  type InternalEvent,
} from "@juno/shared";
import type { RealtimeEmitter } from "./events.js";
import type { PresenceManager } from "./presence.js";

export function createInternalEventsRouter(
  internalApiSecret: string,
  emitter: RealtimeEmitter,
  presence: PresenceManager,
): Router {
  const router = Router();

  router.post(
    "/",
    requireInternalSecret(internalApiSecret),
    express.json({ limit: "16kb" }),
    async (req, res) => {
      const event = internalEventSchema.safeParse(req.body);
      if (!event.success) {
        res.status(400).json({ error: "Invalid internal event" });
        return;
      }

      dispatchEvent(event.data, emitter, presence);
      res.sendStatus(204);
    },
  );

  return router;
}

function requireInternalSecret(expectedSecret: string): RequestHandler {
  return (req, res, next) => {
    const providedSecret = req.get(INTERNAL_API_SECRET_HEADER);
    if (!providedSecret || !isSecretEqual(providedSecret, expectedSecret)) {
      res.sendStatus(401);
      return;
    }

    next();
  };
}

function isSecretEqual(provided: string, expected: string): boolean {
  const providedBytes = Buffer.from(provided);
  const expectedBytes = Buffer.from(expected);
  return (
    providedBytes.length === expectedBytes.length &&
    timingSafeEqual(providedBytes, expectedBytes)
  );
}

function dispatchEvent(
  event: InternalEvent,
  emitter: RealtimeEmitter,
  presence: PresenceManager,
): void {
  switch (event.type) {
    case "presence:update":
    case "activity:new":
    case "chat:message":
    case "friend:request":
    case "notification:new":
    case "notification:updated":
    case "notification:deleted":
    case "app:error":
      emitter.toUsers(event.recipients, event.type, event.payload);
      return;
    case "friend:accepted":
      for (const userId of event.recipients) {
        presence.addFriend(userId, event.payload.friend.id);
      }
      emitter.toUsers(event.recipients, event.type, event.payload);
      emitFriendPresence(event.recipients, event.payload.friend.id, emitter, presence);
      return;
    case "friend:removed":
      emitFriendPresence(event.recipients, event.payload.userId, emitter, presence);
      for (const userId of event.recipients) {
        presence.removeFriend(userId, event.payload.userId);
      }
      emitter.toUsers(event.recipients, event.type, event.payload);
      return;
  }
}

function emitFriendPresence(
  recipients: readonly string[],
  friendId: string,
  emitter: RealtimeEmitter,
  presence: PresenceManager,
): void {
  if (recipients.length === 0) {
    return;
  }
  const online = presence.isOnline(friendId);
  emitter.toUsers(recipients, "presence:update", { userId: friendId, online });
}
