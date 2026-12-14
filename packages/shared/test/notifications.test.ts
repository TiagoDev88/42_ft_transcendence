import assert from "node:assert/strict";
import { test } from "node:test";
import {
  internalEventSchema,
  notificationIdSchema,
  notificationSchema,
  notificationsQuerySchema,
  updateNotificationSchema,
  type AppNotification,
} from "../src/index.js";

const meId = "22222222-2222-4222-8222-222222222222";
const maya = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "maya",
  name: "Maya",
  image: null,
};
const createdAt = "2026-12-14T20:00:00.000Z";

const friendRequest: AppNotification = {
  id: 7,
  type: "friend_request",
  actor: maya,
  data: { requestId: 12 },
  readAt: null,
  createdAt,
};

test("each type accepts only its own data", () => {
  assert.equal(notificationSchema.safeParse(friendRequest).success, true);
  assert.equal(
    notificationSchema.safeParse({ ...friendRequest, type: "message", data: { requestId: 12 } }).success,
    false,
  );
  assert.equal(
    notificationSchema.safeParse({ ...friendRequest, data: { requestId: 12, html: "<b>x</b>" } }).success,
    false,
  );
});

test("friend activity carries the movie and the kind's own field", () => {
  const movie = { tmdbId: 27205, title: "Inception", posterPath: null };
  const base = { id: 8, type: "friend_activity", actor: maya, readAt: null, createdAt };
  assert.equal(notificationSchema.safeParse({ ...base, data: { kind: "rating", rating: 5, movie } }).success, true);
  assert.equal(notificationSchema.safeParse({ ...base, data: { kind: "watched", movie } }).success, true);
  assert.equal(
    notificationSchema.safeParse({ ...base, data: { kind: "list", status: "watched", movie } }).success,
    false,
  );
  assert.equal(notificationSchema.safeParse({ ...base, data: { kind: "rating", rating: 6, movie } }).success, false);
});

test("account notifications have no actor and a known action", () => {
  const base = { id: 9, type: "account", actor: null, readAt: null, createdAt };
  assert.equal(notificationSchema.safeParse({ ...base, data: { action: "password_changed" } }).success, true);
  assert.equal(
    notificationSchema.safeParse({ ...base, data: { action: "api_key_created", name: "script" } }).success,
    true,
  );
  assert.equal(notificationSchema.safeParse({ ...base, data: { action: "sudo" } }).success, false);
});

test("the list query defaults to 20 and caps the limit at 50", () => {
  assert.deepEqual(notificationsQuerySchema.parse({}), { limit: 20, cursor: undefined });
  assert.deepEqual(notificationsQuerySchema.parse({ limit: "50", cursor: "7" }), { limit: 50, cursor: 7 });
  for (const query of [{ limit: "51" }, { limit: "0" }, { cursor: "-1" }, { cursor: "x" }, { other: "1" }]) {
    assert.equal(notificationsQuerySchema.safeParse(query).success, false);
  }
});

test("ids are positive Postgres integers; the update body is only { read }", () => {
  assert.equal(notificationIdSchema.parse("42"), 42);
  for (const id of ["0", "-1", "1.5", "abc", "2147483648"]) {
    assert.equal(notificationIdSchema.safeParse(id).success, false);
  }
  assert.equal(updateNotificationSchema.safeParse({ read: true }).success, true);
  assert.equal(updateNotificationSchema.safeParse({ read: "yes" }).success, false);
  assert.equal(updateNotificationSchema.safeParse({ read: true, userId: meId }).success, false);
});

test("the three socket events pass the internal event contract", () => {
  const events = [
    { type: "notification:new", payload: { notification: friendRequest, unreadCount: 1 } },
    { type: "notification:updated", payload: { ids: [7], read: true, unreadCount: 0 } },
    { type: "notification:updated", payload: { ids: "all", read: true, unreadCount: 0 } },
    { type: "notification:deleted", payload: { ids: [7], unreadCount: 0 } },
  ];
  for (const event of events) {
    assert.equal(internalEventSchema.safeParse({ ...event, recipients: [meId] }).success, true, event.type);
  }
  assert.equal(
    internalEventSchema.safeParse({
      type: "notification:deleted",
      payload: { ids: [7], unreadCount: -1 },
      recipients: [meId],
    }).success,
    false,
  );
});
