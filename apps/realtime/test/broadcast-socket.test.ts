import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import express from "express";
import { Server } from "socket.io";
import { io as createSocketClient, type Socket as ClientSocket } from "socket.io-client";
import type { Activity, ChatMessage, ServerToClientEvents } from "@juno/shared";
import { createEmitter } from "../src/events.js";
import { createInternalEventsRouter } from "../src/internal-events.js";
import { PresenceManager } from "../src/presence.js";
import { registerPresenceSocketHandlers } from "../src/presence-sockets.js";
import type {
  ClientToServerEvents,
  InterServerEvents,
  RealtimeServer,
  SessionUser,
  SocketData,
} from "../src/session.js";

const userA = "11111111-1111-4111-8111-111111111111";
const userB = "22222222-2222-4222-8222-222222222222";
const userC = "33333333-3333-4333-8333-333333333333";
const offlineUser = "44444444-4444-4444-8444-444444444444";
const secret = "test-internal-api-secret";

type TestClient = {
  socket: ClientSocket<ServerToClientEvents, ClientToServerEvents>;
  activities: Activity[];
  messages: ChatMessage[];
};

async function connectClient(url: string, userId: string): Promise<TestClient> {
  const socket = createSocketClient(url, {
    auth: { userId },
    forceNew: true,
    reconnection: false,
    transports: ["websocket"],
  });
  const activities: Activity[] = [];
  const messages: ChatMessage[] = [];
  socket.on("activity:new", (activity) => activities.push(activity));
  socket.on("chat:message", (message) => messages.push(message));
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out connecting test client")), 5_000);
    socket.once("session:ready", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  }).catch((error: unknown) => {
    socket.disconnect();
    throw error;
  });
  return { socket, activities, messages };
}

function waitForMarker(client: TestClient): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.socket.off("app:error", onMarker);
      reject(new Error("Timed out waiting for broadcast marker"));
    }, 5_000);
    const onMarker = (event: { message: string }) => {
      if (event.message !== "broadcast-test-marker") return;
      clearTimeout(timer);
      client.socket.off("app:error", onMarker);
      resolve();
    };
    client.socket.on("app:error", onMarker);
  });
}

test("internal events reach only their recipients, including all their tabs", async (t) => {
  const users: Record<string, SessionUser> = {
    [userA]: { id: userA, username: "a", name: "User A", friendIds: [userB] },
    [userB]: { id: userB, username: "b", name: "User B", friendIds: [userA] },
    [userC]: { id: userC, username: "c", name: "User C", friendIds: [] },
  };
  const app = express();
  const httpServer = createServer(app);
  const io: RealtimeServer = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, { serveClient: false });

  io.use((socket, next) => {
    const userId: unknown = socket.handshake.auth.userId;
    if (typeof userId !== "string" || !users[userId]) {
      next(new Error("unauthorized"));
      return;
    }
    socket.data.user = users[userId];
    next();
  });

  const emitter = createEmitter(io);
  const presence = new PresenceManager((actorId, online, friendIds) => {
    emitter.toUsers(friendIds, "presence:update", { userId: actorId, online });
  });
  app.use("/internal/events", createInternalEventsRouter(secret, emitter, presence));
  registerPresenceSocketHandlers(io, emitter, presence);

  const clients: TestClient[] = [];
  t.after(async () => {
    for (const client of clients) client.socket.disconnect();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    presence.close();
  });

  httpServer.listen(0, "127.0.0.1");
  await once(httpServer, "listening");
  const address = httpServer.address();
  if (!address || typeof address === "string") {
    throw new Error("Test HTTP server did not bind to a TCP port");
  }
  const url = `http://127.0.0.1:${address.port}`;

  const a = await connectClient(url, userA);
  clients.push(a);
  const aSecondTab = await connectClient(url, userA);
  clients.push(aSecondTab);
  const b = await connectClient(url, userB);
  clients.push(b);
  const c = await connectClient(url, userC);
  clients.push(c);

  const activity: Activity = {
    id: "rating:1:2026-12-03T22:00:00.000Z",
    actor: { id: userA, username: "a", name: "User A", image: null },
    movie: { tmdbId: 27205, title: "Inception", posterPath: null },
    kind: "rating",
    rating: 5,
    createdAt: "2026-12-03T22:00:00.000Z",
  };
  const message: ChatMessage = {
    id: 1,
    senderId: userA,
    receiverId: userB,
    content: "hello",
    createdAt: "2026-12-03T22:00:01.000Z",
  };

  async function relay(type: string, payload: Activity | ChatMessage, recipients: string[]) {
    const response = await fetch(`${url}/internal/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-api-secret": secret },
      body: JSON.stringify({ type, payload, recipients }),
    });
    assert.equal(response.status, 204);
  }

  await relay("activity:new", activity, [userB, userB, offlineUser]);
  await relay("chat:message", message, [userA, userB, userA]);
  await relay("chat:message", message, []);

  const markers = clients.map(waitForMarker);
  emitter.toUsers([userA, userB, userC], "app:error", { message: "broadcast-test-marker" });
  await Promise.all(markers);

  assert.deepEqual(b.activities, [activity]);
  assert.deepEqual(a.activities, []);
  assert.deepEqual(aSecondTab.activities, []);
  assert.deepEqual(c.activities, []);
  assert.deepEqual(a.messages, [message]);
  assert.deepEqual(aSecondTab.messages, [message]);
  assert.deepEqual(b.messages, [message]);
  assert.deepEqual(c.messages, []);
});
