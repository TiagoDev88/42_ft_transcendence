import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { io as createClient } from "socket.io-client";
import { EVENTS } from "../public/events.js";
import { createDemoServer } from "../server.js";

test("demo authenticates users, relays chat, tracks presence, and rejects invalid tokens", async (t) => {
  const { httpServer, io } = createDemoServer();
  await new Promise((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(0, "127.0.0.1", resolve);
  });

  t.after(async () => {
    await new Promise((resolve) => io.close(resolve));
  });

  const address = httpServer.address();
  const url = `http://127.0.0.1:${address.port}`;

  const pageResponse = await fetch(url);
  assert.equal(pageResponse.status, 200);
  assert.match(await pageResponse.text(), /JUNO Socket\.io PoC/);
  assert.equal((await fetch(`${url}/events.js`)).status, 200);
  assert.equal((await fetch(`${url}/socket.io/socket.io.js`)).status, 200);

  const alice = createClient(url, {
    auth: { token: "demo-alice" },
    autoConnect: false,
    reconnection: false,
  });
  const aliceReady = once(alice, EVENTS.SESSION_READY);
  const aliceConnect = once(alice, "connect");
  alice.connect();
  await aliceConnect;
  assert.deepEqual(await aliceReady, [{ userId: "alice", name: "Alice" }]);

  const bobOnline = once(alice, EVENTS.PRESENCE_UPDATE);
  const bob = createClient(url, {
    auth: { token: "demo-bob" },
    autoConnect: false,
    reconnection: false,
  });
  const bobConnect = once(bob, "connect");
  bob.connect();
  await bobConnect;
  assert.deepEqual(await bobOnline, [{ userId: "bob", online: true }]);

  const messageReceived = once(bob, EVENTS.CHAT_MESSAGE);
  alice.emit(EVENTS.CHAT_SEND, { text: "Hello from Alice" });
  const [message] = await messageReceived;
  assert.equal(message.fromUserId, "alice");
  assert.equal(message.fromName, "Alice");
  assert.equal(message.text, "Hello from Alice");

  const bobOffline = once(bob, EVENTS.PRESENCE_UPDATE);
  alice.disconnect();
  assert.deepEqual(await bobOffline, [{ userId: "alice", online: false }]);
  bob.disconnect();

  const rejectedClient = createClient(url, {
    auth: { token: "invalid-token" },
    autoConnect: false,
    reconnection: false,
  });
  const [error] = await new Promise((resolve) => {
    rejectedClient.once("connect_error", (...args) => resolve(args));
    rejectedClient.connect();
  });
  assert.equal(error.message, "unauthorized");
  rejectedClient.disconnect();
});
