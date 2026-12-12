import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";
import { Server } from "socket.io";
import { io as createSocketClient, type Socket as ClientSocket } from "socket.io-client";
import type { PresenceUpdate, ServerToClientEvents } from "@juno/shared";
import { createEmitter } from "../src/events.js";
import { PresenceManager } from "../src/presence.js";
import { registerPresenceSocketHandlers } from "../src/presence-sockets.js";
import {
  createSessionMiddleware,
  type ClientToServerEvents,
  type InterServerEvents,
  type RealtimeServer,
  type SocketData,
} from "../src/session.js";

const userA = "11111111-1111-4111-8111-111111111111";
const userB = "22222222-2222-4222-8222-222222222222";
type TestSocket = ClientSocket<ServerToClientEvents, ClientToServerEvents>;

async function setup(t: TestContext) {
  let aSessionValid = true;
  let aSessionChecks = 0;
  const fetcher: typeof fetch = async (input, init) => {
    const cookie = new Headers(init?.headers).get("cookie");
    const isA = cookie === "session=a";
    const isB = cookie === "session=b";
    if (!isA && !isB) return new Response(null, { status: 401 });

    if (String(input) === "http://web:3000/internal/session") {
      if (isA) {
        aSessionChecks++;
        if (!aSessionValid) return new Response(null, { status: 401 });
      }
      return Response.json({
        id: isA ? userA : userB,
        username: isA ? "a" : "b",
        name: isA ? "User A" : "User B",
      });
    }
    if (String(input) === "http://web:3000/api/me/friends") {
      return Response.json({ friends: [{ id: isA ? userB : userA }] });
    }
    throw new Error(`Unexpected request: ${String(input)}`);
  };

  const httpServer = createServer();
  const io: RealtimeServer = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, { serveClient: false });
  io.use(createSessionMiddleware({
    webInternalUrl: "http://web:3000",
    internalApiSecret: "test-secret",
  }, fetcher));
  const emitter = createEmitter(io);
  const presence = new PresenceManager((userId, online, friendIds) => {
    emitter.toUsers(friendIds, "presence:update", { userId, online });
  }, 2_000);
  registerPresenceSocketHandlers(io, emitter, presence);

  const sockets: TestSocket[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.disconnect();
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

  function connect(cookie: string): TestSocket {
    const socket = createSocketClient(url, {
      extraHeaders: { cookie },
      forceNew: true,
      transports: ["websocket"],
      reconnection: true,
      reconnectionDelay: 100,
      reconnectionDelayMax: 100,
      randomizationFactor: 0,
    });
    sockets.push(socket);
    return socket;
  }

  function interrupt(socket: TestSocket): void {
    const serverSocket = socket.id && io.sockets.sockets.get(socket.id);
    assert.ok(serverSocket, "client must have a connected server socket");
    serverSocket.conn.close();
  }

  return {
    connect,
    emitter,
    interrupt,
    expireASession: () => { aSessionValid = false; },
    getASessionChecks: () => aSessionChecks,
  };
}

function waitForSocketEvent<T>(
  register: (listener: (value: T) => void) => void,
  unregister: (listener: (value: T) => void) => void,
  matches: (value: T) => boolean = () => true,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unregister(listener);
      reject(new Error("Timed out waiting for socket event"));
    }, 5_000);
    const listener = (value: T) => {
      if (!matches(value)) return;
      clearTimeout(timer);
      unregister(listener);
      resolve(value);
    };
    register(listener);
  });
}

function waitForReady(socket: TestSocket) {
  return waitForSocketEvent(
    (listener) => socket.on("session:ready", listener),
    (listener) => socket.off("session:ready", listener),
  );
}

function waitForPresence(socket: TestSocket, userId: string, online: boolean) {
  return waitForSocketEvent<PresenceUpdate>(
    (listener) => socket.on("presence:update", listener),
    (listener) => socket.off("presence:update", listener),
    (update) => update.userId === userId && update.online === online,
  );
}

test("transport reconnect revalidates the session, rejoins the room and preserves presence", async (t) => {
  const fixture = await setup(t);
  const b = fixture.connect("session=b");
  const bUpdates: PresenceUpdate[] = [];
  b.on("presence:update", (update) => bUpdates.push(update));
  const initialSnapshot = waitForPresence(b, userA, false);
  await waitForReady(b);
  await initialSnapshot;
  bUpdates.length = 0;

  const aOnline = waitForPresence(b, userA, true);
  const a = fixture.connect("session=a");
  await waitForReady(a);
  await aOnline;
  assert.deepEqual(bUpdates, [{ userId: userA, online: true }]);

  const previousSocketId = a.id;
  const reconnected = waitForReady(a);
  const restoredSnapshot = waitForPresence(a, userB, true);
  fixture.interrupt(a);
  await reconnected;
  await restoredSnapshot;

  assert.notEqual(a.id, previousSocketId);
  assert.equal(fixture.getASessionChecks(), 2);
  const delivered = waitForSocketEvent<{ message: string }>(
    (listener) => a.on("app:error", listener),
    (listener) => a.off("app:error", listener),
  );
  fixture.emitter.toUser(userA, "app:error", { message: "room rejoined" });
  assert.deepEqual(await delivered, { message: "room rejoined" });
  assert.deepEqual(bUpdates, [{ userId: userA, online: true }]);
});

test("an expired session is rejected on the next transport reconnect", async (t) => {
  const fixture = await setup(t);
  const a = fixture.connect("session=a");
  await waitForReady(a);
  fixture.expireASession();

  const rejected = waitForSocketEvent<Error>(
    (listener) => a.on("connect_error", listener),
    (listener) => a.off("connect_error", listener),
  );
  fixture.interrupt(a);
  const error = await rejected;

  assert.equal(error.message, "unauthorized");
  assert.equal(a.connected, false);
  assert.equal(fixture.getASessionChecks(), 2);
});
