// Unit tests of the `activity:new` payloads (#208). Each payload is checked
// against Edgar's `internalEventSchema` (the contract that `emitEvent`
// validates), so a field that does not match fails here, not in the live feed.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { internalEventSchema, type Activity } from "@juno/shared";
import { listActivity, ratingActivity } from "../src/lib/services/activity-payload";

const maya = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "maya",
  name: "Maya",
  image: null,
};
const friendId = "22222222-2222-4222-8222-222222222222";
const inception = { tmdbId: 27205, title: "Inception", posterPath: null };
const saved = { id: 42, updatedAt: new Date("2026-11-25T20:00:00.000Z") };

function passesContract(payload: Activity): boolean {
  return internalEventSchema.safeParse({
    type: "activity:new",
    payload,
    recipients: [friendId],
  }).success;
}

test("a movie added to a list is a list event, with the contract's id", () => {
  const payload = listActivity(maya, inception, saved, "watching");
  assert.deepEqual(payload, {
    id: "tracking:42:2026-11-25T20:00:00.000Z",
    actor: maya,
    movie: inception,
    kind: "list",
    status: "watching",
    createdAt: "2026-11-25T20:00:00.000Z",
  });
  assert.ok(passesContract(payload));
});

test("to_be_watched and dropped are list events too", () => {
  for (const status of ["to_be_watched", "dropped"] as const) {
    const payload = listActivity(maya, inception, saved, status);
    assert.equal(payload.kind, "list");
    assert.ok(passesContract(payload), status);
  }
});

test("a movie marked as watched is a watched event", () => {
  const payload = listActivity(maya, inception, saved, "watched");
  assert.equal(payload.kind, "watched");
  assert.ok(passesContract(payload));
});

test("a rating is a rating event, with its own id", () => {
  const payload = ratingActivity(maya, inception, saved, 5);
  assert.deepEqual(payload, {
    id: "rating:42:2026-11-25T20:00:00.000Z",
    actor: maya,
    movie: inception,
    kind: "rating",
    rating: 5,
    createdAt: "2026-11-25T20:00:00.000Z",
  });
  assert.ok(passesContract(payload));
});

test("a new save of the same row gets a new id", () => {
  const later = { id: 42, updatedAt: new Date("2026-11-26T09:30:00.000Z") };
  assert.notEqual(
    listActivity(maya, inception, saved, "watched").id,
    listActivity(maya, inception, later, "watched").id,
  );
});
