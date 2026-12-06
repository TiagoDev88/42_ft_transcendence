import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { PresenceManager } from "../src/presence.js";

type PresenceChange = {
  userId: string;
  online: boolean;
  friendIds: string[];
};

function createManager(gracePeriodMs = 25) {
  const changes: PresenceChange[] = [];
  const presence = new PresenceManager(
    (userId, online, friendIds) => {
      changes.push({ userId, online, friendIds: [...friendIds] });
    },
    gracePeriodMs,
  );
  return { changes, presence };
}

test("presence is per user across sockets and waits for the last disconnect", async (t) => {
  const { changes, presence } = createManager();
  t.after(() => presence.close());

  presence.connect("user-a", "socket-1", ["user-b", "user-a"]);
  presence.connect("user-a", "socket-2", ["user-b"]);

  assert.equal(presence.connectedUserCount, 1);
  assert.deepEqual(changes, [{
    userId: "user-a",
    online: true,
    friendIds: ["user-b"],
  }]);

  presence.disconnect("user-a", "socket-1");
  assert.equal(presence.isOnline("user-a"), true);
  assert.equal(changes.length, 1);

  presence.disconnect("user-a", "socket-2");
  assert.equal(presence.isOnline("user-a"), true);
  await delay(40);

  assert.equal(presence.isOnline("user-a"), false);
  assert.equal(presence.connectedUserCount, 0);
  assert.deepEqual(changes[1], {
    userId: "user-a",
    online: false,
    friendIds: ["user-b"],
  });
});

test("reconnecting during the grace period cancels the offline transition", async (t) => {
  const { changes, presence } = createManager(30);
  t.after(() => presence.close());

  presence.connect("user-a", "socket-1", ["user-b"]);
  presence.disconnect("user-a", "socket-1");
  await delay(5);
  presence.connect("user-a", "socket-2", ["user-b"]);
  await delay(40);

  assert.equal(presence.isOnline("user-a"), true);
  assert.equal(presence.connectedUserCount, 1);
  assert.deepEqual(changes, [{
    userId: "user-a",
    online: true,
    friendIds: ["user-b"],
  }]);
});

test("friend events update the in-memory recipients for later presence changes", () => {
  const { presence } = createManager();

  presence.addFriend("offline-user", "user-b");
  assert.deepEqual(presence.getFriendIds("offline-user"), []);

  presence.connect("user-a", "socket-a", []);
  presence.addFriend("user-a", "user-b");
  presence.addFriend("user-a", "user-a");
  assert.deepEqual(presence.getFriendIds("user-a"), ["user-b"]);

  presence.removeFriend("user-a", "user-b");
  assert.deepEqual(presence.getFriendIds("user-a"), []);
});
