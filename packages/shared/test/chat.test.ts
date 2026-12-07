import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chatHistoryQuerySchema,
  sendMessageSchema,
} from "../src/index.js";

const friendId = "22222222-2222-4222-8222-222222222222";

test("send message trims content and accepts the 500-character limit", () => {
  assert.deepEqual(
    sendMessageSchema.parse({ receiverId: friendId, content: "  hello  " }),
    { receiverId: friendId, content: "hello" },
  );
  assert.equal(
    sendMessageSchema.safeParse({ receiverId: friendId, content: "x".repeat(500) }).success,
    true,
  );
});

test("send message rejects empty, oversized, and extra fields", () => {
  for (const body of [
    { receiverId: friendId, content: "  " },
    { receiverId: friendId, content: "x".repeat(501) },
    { receiverId: friendId, content: "hello", senderId: friendId },
    { receiverId: "not-a-uuid", content: "hello" },
  ]) {
    assert.equal(sendMessageSchema.safeParse(body).success, false);
  }
});

test("chat history defaults to 20 and parses both cursor modes", () => {
  const defaultQuery = chatHistoryQuerySchema.parse({ friendId });
  assert.equal(defaultQuery.limit, 20);
  assert.equal(defaultQuery.friendId, friendId);

  const paginatedQuery = chatHistoryQuerySchema.parse({
    friendId,
    limit: "50",
    cursor: "73",
    since: "2026-12-03T22:00:00.000Z",
  });
  assert.equal(paginatedQuery.limit, 50);
  assert.equal(paginatedQuery.cursor, 73);
  assert.equal(paginatedQuery.since, "2026-12-03T22:00:00.000Z");
});

test("chat history rejects invalid limits, cursors, IDs, and timestamps", () => {
  for (const query of [
    { friendId, limit: "0" },
    { friendId, limit: "51" },
    { friendId, cursor: "0" },
    { friendId, cursor: "01" },
    { friendId: "not-a-uuid" },
    { friendId, since: "yesterday" },
    { friendId, unknown: "value" },
  ]) {
    assert.equal(chatHistoryQuerySchema.safeParse(query).success, false);
  }
});
