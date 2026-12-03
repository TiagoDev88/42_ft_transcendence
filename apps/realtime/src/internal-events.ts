import { timingSafeEqual } from "node:crypto";
import express, { type RequestHandler, Router } from "express";
import {
  INTERNAL_API_SECRET_HEADER,
  internalEventSchema,
  type InternalEvent,
} from "@juno/shared";
import type { RealtimeEmitter } from "./events.js";

export function createInternalEventsRouter(
  internalApiSecret: string,
  emitter: RealtimeEmitter,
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

      await dispatchEvent(event.data, emitter);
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

async function dispatchEvent(event: InternalEvent, emitter: RealtimeEmitter): Promise<void> {
  switch (event.type) {
    case "presence:update":
    case "activity:new":
    case "chat:message":
    case "friend:request":
    case "app:error":
      emitter.toUsers(event.recipients, event.type, event.payload);
      return;
    case "friend:accepted":
      emitter.toUsers(event.recipients, event.type, event.payload);
      await emitFriendPresence(event.recipients, event.payload.friend.id, emitter);
      return;
    case "friend:removed":
      await emitFriendPresence(event.recipients, event.payload.userId, emitter);
      emitter.toUsers(event.recipients, event.type, event.payload);
      return;
  }
}

async function emitFriendPresence(
  recipients: readonly string[],
  friendId: string,
  emitter: RealtimeEmitter,
): Promise<void> {
  if (recipients.length === 0) {
    return;
  }
  const online = await emitter.isUserOnline(friendId);
  emitter.toUsers(recipients, "presence:update", { userId: friendId, online });
}
