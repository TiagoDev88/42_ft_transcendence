import assert from "node:assert/strict";
import { test } from "node:test";

import { addToast, MAX_TOASTS } from "../src/lib/toast-queue";

type Item = { id: number; key?: string; title: string };

test("adds a toast at the end", () => {
  const list: Item[] = [{ id: 1, title: "a" }];
  assert.deepEqual(addToast(list, { id: 2, title: "b" }), [
    { id: 1, title: "a" },
    { id: 2, title: "b" },
  ]);
});

test("keeps at most MAX_TOASTS, dropping the oldest", () => {
  let list: Item[] = [];
  for (let id = 1; id <= MAX_TOASTS + 2; id++) list = addToast(list, { id, title: String(id) });
  assert.equal(list.length, MAX_TOASTS);
  assert.equal(list[0].id, 3);
});

test("a toast with the same key replaces the old one (three messages, one toast)", () => {
  let list: Item[] = [];
  list = addToast(list, { id: 1, key: "notification-7", title: "Ana sent you a message." });
  list = addToast(list, { id: 2, key: "notification-9", title: "Rui sent you a friend request." });
  list = addToast(list, { id: 3, key: "notification-7", title: "Ana sent you 2 messages." });
  list = addToast(list, { id: 4, key: "notification-7", title: "Ana sent you 3 messages." });
  assert.deepEqual(
    list.map((t) => t.title),
    ["Rui sent you a friend request.", "Ana sent you 3 messages."],
  );
});

test("toasts without a key never replace each other", () => {
  let list: Item[] = [];
  list = addToast(list, { id: 1, title: "Added to Watching" });
  list = addToast(list, { id: 2, title: "Added to Watching" });
  assert.equal(list.length, 2);
});

test("does not change the list it receives", () => {
  const list: Item[] = [{ id: 1, key: "k", title: "a" }];
  addToast(list, { id: 2, key: "k", title: "b" });
  assert.deepEqual(list, [{ id: 1, key: "k", title: "a" }]);
});
