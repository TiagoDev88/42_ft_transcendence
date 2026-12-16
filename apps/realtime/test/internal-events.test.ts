import assert from "node:assert/strict";
import { createServer, type Server as HttpServer } from "node:http";
import { once } from "node:events";
import express from "express";
import { test } from "node:test";
import {
  createEmitter,
  type SocketEventServer,
} from "../src/events.js";
import { createInternalEventsRouter } from "../src/internal-events.js";
import { PresenceManager } from "../src/presence.js";

const internalApiSecret = "test-internal-api-secret";
const actorId = "11111111-1111-4111-8111-111111111111";
const recipientId = "22222222-2222-4222-8222-222222222222";
const secondRecipientId = "33333333-3333-4333-8333-333333333333";

type EmittedCall = {
  rooms: string[];
  event: string;
  payload: unknown;
};

async function startTestServer() {
  const calls: EmittedCall[] = [];
  const presence = new PresenceManager(() => {});
  presence.connect(actorId, "actor-socket", []);
  const io: SocketEventServer = {
    to(rooms) {
      return {
        emit(event, payload) {
          calls.push({ rooms, event, payload });
          return true;
        },
      };
    },
    in(room) {
      return {
        async fetchSockets() {
          return room === `user:${actorId}` ? [{}] : [];
        },
      };
    },
  };
  const app = express();
  app.use(
    "/internal/events",
    createInternalEventsRouter(internalApiSecret, createEmitter(io), presence),
  );
  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test HTTP server did not bind to a TCP port");
  }

  return {
    calls,
    presence,
    server,
    url: `http://127.0.0.1:${address.port}/internal/events`,
  };
}

async function closeServer(server: HttpServer): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}

function presenceEvent(recipients: string[] = [recipientId]) {
  return {
    type: "presence:update",
    payload: { userId: actorId, online: true },
    recipients,
  };
}

test("internal events rejects requests without the shared secret", async (t) => {
  const fixture = await startTestServer();
  t.after(() => closeServer(fixture.server));

  const missingSecret = await fetch(fixture.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(presenceEvent()),
  });
  assert.equal(missingSecret.status, 401);

  const wrongSecret = await fetch(fixture.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-secret": "wrong-secret",
    },
    body: JSON.stringify(presenceEvent()),
  });
  assert.equal(wrongSecret.status, 401);
  assert.equal(fixture.calls.length, 0);
});

test("internal events rejects payloads that do not match the shared schema", async (t) => {
  const fixture = await startTestServer();
  t.after(() => closeServer(fixture.server));

  const response = await fetch(fixture.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-secret": internalApiSecret,
    },
    body: JSON.stringify({
      ...presenceEvent(),
      payload: { userId: "not-a-uuid", online: "yes" },
    }),
  });

  assert.equal(response.status, 400);
  assert.equal(fixture.calls.length, 0);
});

test("internal events emits once to the requested user rooms", async (t) => {
  const fixture = await startTestServer();
  t.after(() => closeServer(fixture.server));

  const response = await fetch(fixture.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-secret": internalApiSecret,
    },
    body: JSON.stringify(presenceEvent([
      recipientId,
      secondRecipientId,
      recipientId,
    ])),
  });

  assert.equal(response.status, 204);
  assert.deepEqual(fixture.calls, [{
    rooms: [`user:${recipientId}`, `user:${secondRecipientId}`],
    event: "presence:update",
    payload: { userId: actorId, online: true },
  }]);
});

test("internal events skips emitting when there are no recipients", async (t) => {
  const fixture = await startTestServer();
  t.after(() => closeServer(fixture.server));

  const response = await fetch(fixture.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-secret": internalApiSecret,
    },
    body: JSON.stringify(presenceEvent([])),
  });

  assert.equal(response.status, 204);
  assert.equal(fixture.calls.length, 0);
});

test("friend acceptance emits the friend's current presence to the recipient", async (t) => {
  const fixture = await startTestServer();
  t.after(() => closeServer(fixture.server));
  fixture.presence.connect(recipientId, "recipient-socket", []);

  const response = await fetch(fixture.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-secret": internalApiSecret,
    },
    body: JSON.stringify({
      type: "friend:accepted",
      payload: {
        friend: {
          id: actorId,
          username: "maya",
          name: "Maya",
          image: null,
        },
      },
      recipients: [recipientId],
    }),
  });

  assert.equal(response.status, 204);
  assert.deepEqual(fixture.calls, [
    {
      rooms: [`user:${recipientId}`],
      event: "friend:accepted",
      payload: {
        friend: {
          id: actorId,
          username: "maya",
          name: "Maya",
          image: null,
        },
      },
    },
    {
      rooms: [`user:${recipientId}`],
      event: "presence:update",
      payload: { userId: actorId, online: true },
    },
  ]);
  assert.deepEqual(fixture.presence.getFriendIds(recipientId), [actorId]);
});

test("friend removal sends a final presence snapshot before the removal event", async (t) => {
  const fixture = await startTestServer();
  fixture.presence.addFriend(recipientId, actorId);
  t.after(() => closeServer(fixture.server));

  const response = await fetch(fixture.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-secret": internalApiSecret,
    },
    body: JSON.stringify({
      type: "friend:removed",
      payload: { userId: actorId },
      recipients: [recipientId],
    }),
  });

  assert.equal(response.status, 204);
  assert.deepEqual(fixture.calls, [
    {
      rooms: [`user:${recipientId}`],
      event: "presence:update",
      payload: { userId: actorId, online: true },
    },
    {
      rooms: [`user:${recipientId}`],
      event: "friend:removed",
      payload: { userId: actorId },
    },
  ]);
  assert.deepEqual(fixture.presence.getFriendIds(recipientId), []);
});

test("notification events reach only the notified user, not the actor (#142)", async (t) => {
  const fixture = await startTestServer();
  t.after(() => closeServer(fixture.server));

  const notification = {
    id: 7,
    type: "friend_request",
    actor: { id: actorId, username: "maya", name: "Maya", image: null },
    data: { requestId: 12 },
    readAt: null,
    createdAt: "2026-12-14T20:00:00.000Z",
  };
  const events = [
    { type: "notification:new", payload: { notification, unreadCount: 1 } },
    { type: "notification:updated", payload: { ids: "all", read: true, unreadCount: 0 } },
    { type: "notification:deleted", payload: { ids: [7], unreadCount: 0 } },
  ];

  for (const event of events) {
    const response = await fetch(fixture.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-api-secret": internalApiSecret,
      },
      body: JSON.stringify({ ...event, recipients: [recipientId] }),
    });
    assert.equal(response.status, 204, event.type);
  }

  assert.deepEqual(
    fixture.calls,
    events.map((event) => ({ rooms: [`user:${recipientId}`], event: event.type, payload: event.payload })),
  );
});

test("notification events with markup in the data are refused (#142)", async (t) => {
  const fixture = await startTestServer();
  t.after(() => closeServer(fixture.server));

  const response = await fetch(fixture.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-secret": internalApiSecret,
    },
    body: JSON.stringify({
      type: "notification:new",
      payload: {
        notification: {
          id: 7,
          type: "welcome",
          actor: null,
          data: { html: "<img src=x onerror=alert(1)>" },
          readAt: null,
          createdAt: "2026-12-14T20:00:00.000Z",
        },
        unreadCount: 1,
      },
      recipients: [recipientId],
    }),
  });

  assert.equal(response.status, 400);
  assert.equal(fixture.calls.length, 0);
});
