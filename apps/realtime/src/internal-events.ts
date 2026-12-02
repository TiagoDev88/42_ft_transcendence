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
    (req, res) => {
      const event = internalEventSchema.safeParse(req.body);
      if (!event.success) {
        res.status(400).json({ error: "Invalid internal event" });
        return;
      }

      dispatchEvent(event.data, emitter);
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

function dispatchEvent(event: InternalEvent, emitter: RealtimeEmitter): void {
  switch (event.type) {
    case "presence:update":
    case "activity:new":
    case "chat:message":
    case "friend:request":
    case "friend:accepted":
    case "friend:removed":
    case "app:error":
      emitter.toUsers(event.recipients, event.type, event.payload);
      return;
  }
}
