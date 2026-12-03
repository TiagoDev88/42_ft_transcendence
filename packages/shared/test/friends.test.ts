import assert from "node:assert/strict";
import { test } from "node:test";
import {
  friendUserIdSchema,
  friendRelationshipSchema,
  friendRequestIdSchema,
  sendFriendRequestSchema,
} from "../src/friends.js";

test("friend request accepts a username", () => {
  assert.deepEqual(sendFriendRequestSchema.parse({ username: "maya_2" }), {
    username: "maya_2",
  });
});

test("friend request accepts a UUID", () => {
  assert.deepEqual(
    sendFriendRequestSchema.parse({ userId: "22222222-2222-4222-8222-222222222222" }),
    { userId: "22222222-2222-4222-8222-222222222222" },
  );
});

test("friend request requires exactly one supported identifier", () => {
  for (const body of [
    {},
    { username: "maya_2", userId: "22222222-2222-4222-8222-222222222222" },
    { userId: "not-a-uuid" },
    { username: "Maya" },
    { username: "maya_2", unexpected: true },
  ]) {
    assert.equal(sendFriendRequestSchema.safeParse(body).success, false);
  }
});

test("friend request ID parses a positive integer path parameter", () => {
  assert.equal(friendRequestIdSchema.parse("12"), 12);
});

test("friend user ID accepts only a UUID", () => {
  assert.equal(
    friendUserIdSchema.safeParse("22222222-2222-4222-8222-222222222222").success,
    true,
  );
  assert.equal(friendUserIdSchema.safeParse("not-a-uuid").success, false);
});

test("friend request ID rejects zero, leading zeroes, and non-numeric values", () => {
  for (const value of ["0", "01", "-1", "abc", "1.5", "9".repeat(400)]) {
    assert.equal(friendRequestIdSchema.safeParse(value).success, false);
  }
});

test("relationship status requires a request ID only for pending requests", () => {
  assert.equal(friendRelationshipSchema.safeParse({ status: "none", requestId: null }).success, true);
  assert.equal(
    friendRelationshipSchema.safeParse({ status: "request_received", requestId: 12 }).success,
    true,
  );
  assert.equal(friendRelationshipSchema.safeParse({ status: "friends", requestId: 12 }).success, false);
  assert.equal(
    friendRelationshipSchema.safeParse({ status: "request_sent", requestId: null }).success,
    false,
  );
});
