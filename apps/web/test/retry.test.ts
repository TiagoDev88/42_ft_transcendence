// Unit tests of the new attempts for cancelled transactions (#207, #206).
// The errors are fakes with the same `code` as Prisma's.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_ATTEMPTS, isRetryable, withRetry } from "../src/lib/services/retry";

const conflict = { code: "P2034" };
const uniqueRace = { code: "P2002" };

function failing(errors: unknown[], result = "saved") {
  let calls = 0;
  const attempt = async () => {
    calls += 1;
    const error = errors[calls - 1];
    if (error) throw error;
    return result;
  };
  return { attempt, calls: () => calls };
}

test("the first success is returned, with no new attempt", async () => {
  const work = failing([]);
  assert.equal(await withRetry(work.attempt), "saved");
  assert.equal(work.calls(), 1);
});

test("a serialization conflict is tried again", async () => {
  const work = failing([conflict]);
  assert.equal(await withRetry(work.attempt), "saved");
  assert.equal(work.calls(), 2);
});

test("a unique key race is tried again", async () => {
  const work = failing([uniqueRace, conflict]);
  assert.equal(await withRetry(work.attempt), "saved");
  assert.equal(work.calls(), 3);
});

test("it stops after the last attempt and throws the last error", async () => {
  const work = failing([conflict, conflict, conflict, conflict]);
  await assert.rejects(withRetry(work.attempt), conflict);
  assert.equal(work.calls(), MAX_ATTEMPTS);
});

test("any other error is thrown at once", async () => {
  const notWatched = new Error("not_watched");
  const work = failing([notWatched]);
  await assert.rejects(withRetry(work.attempt), notWatched);
  assert.equal(work.calls(), 1);
});

test("only errors with a retryable code count", () => {
  assert.equal(isRetryable(conflict), true);
  assert.equal(isRetryable(uniqueRace), true);
  assert.equal(isRetryable({ code: "P2025" }), false);
  assert.equal(isRetryable(new Error("P2034")), false);
  assert.equal(isRetryable(null), false);
  assert.equal(isRetryable("P2034"), false);
});
