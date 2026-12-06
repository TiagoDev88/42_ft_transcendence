import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { Server } from "socket.io";
import { io as createSocketClient, type Socket as ClientSocket } from "socket.io-client";
import { test } from "node:test";
import type { PresenceUpdate, ServerToClientEvents } from "@juno/shared";
import { createEmitter } from "../src/events.js";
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

type TestClient = {
  socket: ClientSocket<ServerToClientEvents, ClientToServerEvents>;
  presenceUpdates: PresenceUpdate[];
};

async function connectClient(url: string, userId: string): Promise<TestClient> {
  const socket = createSocketClient(url, {
    auth: { userId },
    forceNew: true,
    reconnection: false,
    transports: ["websocket"],
  });
  const presenceUpdates: PresenceUpdate[] = [];
  socket.on("presence:update", (update) => presenceUpdates.push(update));

  await new Promise<void>((resolve, reject) => {
    socket.once("session:ready", () => resolve());
    socket.once("connect_error", reject);
  });

  return { socket, presenceUpdates };
}

function waitForPresence(
  client: TestClient,
  predicate: (update: PresenceUpdate) => boolean,
  timeoutMs = 5_000,
): Promise<PresenceUpdate> {
  const existing = client.presenceUpdates.find(predicate);
  if (existing) {
    return Promise.resolve(existing);
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.socket.off("presence:update", onUpdate);
      reject(new Error("Timed out waiting for presence update"));
    }, timeoutMs);
    const onUpdate = (update: PresenceUpdate) => {
      if (!predicate(update)) {
        return;
      }
      clearTimeout(timer);
      client.socket.off("presence:update", onUpdate);
      resolve(update);
    };
    client.socket.on("presence:update", onUpdate);
  });
}

test("presence is delivered only to friends and survives degraded multi-socket connections", async (t) => {
  const users: Record<string, SessionUser> = {
    [userA]: { id: userA, username: "a", name: "User A", friendIds: [userB] },
    [userB]: { id: userB, username: "b", name: "User B", friendIds: [userA] },
    [userC]: { id: userC, username: "c", name: "User C", friendIds: [] },
  };
  let userAFriendIds: SessionUser["friendIds"] = [userB];
  const httpServer = createServer();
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
    socket.data.user = {
      ...users[userId],
      friendIds: userId === userA ? userAFriendIds : users[userId].friendIds,
    };
    next();
  });

  const emitter = createEmitter(io);
  const presence = new PresenceManager((actorId, online, friendIds) => {
    emitter.toUsers(friendIds, "presence:update", { userId: actorId, online });
  });
  registerPresenceSocketHandlers(io, emitter, presence);

  httpServer.listen(0, "127.0.0.1");
  await once(httpServer, "listening");
  const address = httpServer.address();
  if (!address || typeof address === "string") {
    throw new Error("Test HTTP server did not bind to a TCP port");
  }

  const url = `http://127.0.0.1:${address.port}`;
  const clients: TestClient[] = [];
  t.after(async () => {
    for (const client of clients) {
      client.socket.disconnect();
    }
    await new Promise<void>((resolve) => io.close(() => resolve()));
    presence.close();
  });

  const friend = await connectClient(url, userB);
  clients.push(friend);
  const nonFriend = await connectClient(url, userC);
  clients.push(nonFriend);
  friend.presenceUpdates.length = 0;

  const firstTab = await connectClient(url, userA);
  clients.push(firstTab);
  assert.deepEqual(await waitForPresence(friend, (update) =>
    update.userId === userA && update.online), { userId: userA, online: true });

  friend.socket.disconnect();
  const reconnectingFriend = await connectClient(url, userB);
  clients.push(reconnectingFriend);
  assert.deepEqual(reconnectingFriend.presenceUpdates, [{ userId: userA, online: true }]);

  userAFriendIds = null;
  const secondTab = await connectClient(url, userA);
  clients.push(secondTab);
  assert.deepEqual(
    await waitForPresence(secondTab, (update) => update.userId === userB && update.online),
    { userId: userB, online: true },
  );
  await delay(50);
  assert.deepEqual(reconnectingFriend.presenceUpdates, [{ userId: userA, online: true }]);
  assert.deepEqual(nonFriend.presenceUpdates, []);

  firstTab.socket.disconnect();
  await delay(50);
  assert.deepEqual(reconnectingFriend.presenceUpdates, [{ userId: userA, online: true }]);

  secondTab.socket.disconnect();
  assert.deepEqual(await waitForPresence(reconnectingFriend, (update) =>
    update.userId === userA && !update.online), { userId: userA, online: false });
  assert.deepEqual(nonFriend.presenceUpdates, []);
});
