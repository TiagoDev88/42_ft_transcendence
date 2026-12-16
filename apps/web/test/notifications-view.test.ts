// Unit tests of the notification helpers (#142): entity keys, the shape the
// routes and events return (checked against the shared contract), and the
// words and links of the list.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { notificationNewSchema, type Activity, type AppNotification } from "@juno/shared";
import { mergeNotifications, notificationHref, notificationText } from "../src/lib/notifications/display";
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

// display.ts: the words and links of the list and the toasts.

const iso = createdAt.toISOString();
const base = { id: 1, actor: maya, readAt: null, createdAt: iso };

test("each type reads as one sentence and opens the right page", () => {
  const cases: [AppNotification, string, string][] = [
    [{ ...base, actor: null, type: "welcome", data: {} }, "Welcome to JUNO! Find a movie and add it to one of your lists.", "/discover"],
    [{ ...base, type: "friend_request", data: { requestId: 12 } }, "Maya sent you a friend request.", "/friends"],
    [{ ...base, type: "friend_accepted", data: {} }, "Maya accepted your friend request.", "/users/maya"],
    [{ ...base, type: "friend_removed", data: {} }, "Maya removed you from their friends.", "/users/maya"],
    [{ ...base, type: "message", data: { count: 1 } }, "Maya sent you a message.", `/chat/${maya.id}`],
    [{ ...base, type: "message", data: { count: 3 } }, "Maya sent you 3 messages.", `/chat/${maya.id}`],
    [{ ...base, type: "friend_activity", data: { kind: "list", status: "to_be_watched", movie: inception } }, "Maya added Inception to To be watched.", "/movies/27205"],
    [{ ...base, type: "friend_activity", data: { kind: "watched", movie: inception } }, "Maya watched Inception.", "/movies/27205"],
    [{ ...base, type: "friend_activity", data: { kind: "rating", rating: 5, movie: inception } }, "Maya rated Inception 5 out of 5.", "/movies/27205"],
    [{ ...base, actor: null, type: "account", data: { action: "api_key_created", name: "script" } }, "A new API key was created: script.", "/settings/api-keys"],
    [{ ...base, actor: null, type: "account", data: { action: "password_changed" } }, "Your password was changed. Your other sessions were logged out.", "/settings/profile"],
  ];
  for (const [notification, text, href] of cases) {
    assert.equal(notificationText(notification), text);
    assert.equal(notificationHref(notification), href);
  }
});

test("a username is encoded in the link, never pasted as a path", () => {
  const odd = { ...base, actor: { ...maya, username: "../admin?x" }, type: "friend_accepted" as const, data: {} };
  assert.equal(notificationHref(odd), "/users/..%2Fadmin%3Fx");
});

test("merging keeps one entry per id, the newest version, newest first", () => {
  const older: AppNotification = { ...base, id: 1, type: "message", data: { count: 1 }, createdAt: "2026-12-14T10:00:00.000Z" };
  const other: AppNotification = { ...base, id: 2, type: "friend_accepted", data: {}, createdAt: "2026-12-14T11:00:00.000Z" };
  const merged = mergeNotifications([older, other], [{ ...older, data: { count: 2 }, createdAt: "2026-12-14T12:00:00.000Z" }]);
  assert.deepEqual(merged.map((n) => n.id), [1, 2]);
  assert.deepEqual(merged[0].data, { count: 2 });
});
