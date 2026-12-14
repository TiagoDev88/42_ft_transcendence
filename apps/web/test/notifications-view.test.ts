// Unit tests of the notification helpers (#142): entity keys and the shape
// the routes and events return, checked against the shared contract.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { notificationNewSchema, type Activity } from "@juno/shared";
import { activityData, entityKey, toAppNotification, type NotificationRow } from "../src/lib/notifications/view";

const maya = { id: "11111111-1111-4111-8111-111111111111", username: "maya", name: "Maya", image: null };
const inception = { tmdbId: 27205, title: "Inception", posterPath: null };
const createdAt = new Date("2026-12-14T20:00:00.000Z");

const row: NotificationRow = {
  id: 7,
  type: "friend_request",
  data: { requestId: 12 },
  readAt: null,
  createdAt,
  actor: maya,
};

test("a row becomes the contract's notification, dates as ISO strings", () => {
  const notification = toAppNotification({ ...row, readAt: createdAt });
  assert.deepEqual(notification, {
    id: 7,
    type: "friend_request",
    actor: maya,
    data: { requestId: 12 },
    readAt: "2026-12-14T20:00:00.000Z",
    createdAt: "2026-12-14T20:00:00.000Z",
  });
  assert.ok(notificationNewSchema.safeParse({ notification, unreadCount: 0 }).success);
});

test("an actor without a username shows the name, as in the chat", () => {
  const notification = toAppNotification({ ...row, actor: { ...maya, username: null } });
  assert.equal(notification?.actor?.username, "Maya");
});

test("a row whose data does not match its type is left out", () => {
  assert.equal(toAppNotification({ ...row, data: { requestId: "12" } }), null);
  assert.equal(toAppNotification({ ...row, type: "unknown" }), null);
  assert.equal(toAppNotification({ ...row, type: "message", data: {} }), null);
});

test("account notifications have no actor", () => {
  const notification = toAppNotification({
    ...row,
    type: "account",
    actor: null,
    data: { action: "api_key_created", name: "script" },
  });
  assert.equal(notification?.actor, null);
});

test("the activity data keeps the kind's own field and the movie", () => {
  const base = { id: "tracking:1:x", actor: maya, movie: inception, createdAt: createdAt.toISOString() };
  const cases: [Activity, unknown][] = [
    [{ ...base, kind: "list", status: "watching" }, { kind: "list", status: "watching", movie: inception }],
    [{ ...base, kind: "watched", status: "watched" }, { kind: "watched", movie: inception }],
    [{ ...base, kind: "rating", rating: 4 }, { kind: "rating", rating: 4, movie: inception }],
  ];
  for (const [activity, expected] of cases) {
    const data = activityData(activity);
    assert.deepEqual(data, expected);
    assert.ok(toAppNotification({ ...row, type: "friend_activity", data }), activity.kind);
  }
});

test("entity keys are built from ids only, one per cause", () => {
  assert.equal(entityKey.friendRequest(12), "friend_request:12");
  assert.equal(entityKey.friendship(maya.id), `friendship:${maya.id}`);
  assert.equal(entityKey.conversation(maya.id), `conversation:${maya.id}`);
  assert.equal(entityKey.activity(maya.id, 27205), `activity:${maya.id}:27205`);
  // Same actor, another movie: another row.
  assert.notEqual(entityKey.activity(maya.id, 27205), entityKey.activity(maya.id, 155));
});
