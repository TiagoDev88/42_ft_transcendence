// Unit tests of the new attempts for cancelled transactions (#207, #206).
// The two cancellation shapes are copied from real web logs (Tiago's parallel
// test on #217), not invented: Prisma's P2034, and the driver adapter's error
// thrown at COMMIT. Waiting is faked, so no test sleeps. Timing under real
// load is checked by the smoke test (lists-api.mjs, checkConcurrency).
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BASE_DELAY_MS,
  DatabaseBusyError,
  MAX_ATTEMPTS,
  backoffDelay,
  isRetryable,
  withRetry,
} from "../src/lib/services/retry";

/** Prisma's shape inside a transaction: `prisma.tracking.create()` → P2034. */
const prismaConflict = { code: "P2034", meta: { modelName: "Tracking" }, clientVersion: "7.10.1" };

/** The driver adapter's shape at COMMIT: no `code`, the conflict is in `cause`. */
function adapterError(originalCode: string, kind: string): Error {
  const error = new Error(kind, {
    cause: { originalCode, originalMessage: "could not serialize access", kind },
  });
  error.name = "DriverAdapterError";
  return error;
}

const commitConflict = adapterError("40001", "TransactionWriteConflict");
const deadlock = adapterError("40P01", "TransactionWriteConflict");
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

function recordedWaits() {
  const waits: number[] = [];
  const wait = async (ms: number) => {
    waits.push(ms);
  };
  return { wait, waits };
}

test("the first success is returned, with no new attempt and no wait", async () => {
  const work = failing([]);
  const { wait, waits } = recordedWaits();
  assert.equal(await withRetry(work.attempt, wait), "saved");
  assert.equal(work.calls(), 1);
  assert.deepEqual(waits, []);
});

test("both real shapes of a cancellation are tried again", async () => {
  for (const cancelled of [prismaConflict, commitConflict, deadlock, uniqueRace]) {
    const work = failing([cancelled]);
    const { wait } = recordedWaits();
    assert.equal(await withRetry(work.attempt, wait), "saved");
    assert.equal(work.calls(), 2);
  }
});

test("it waits before each new attempt, within a limit that doubles", async () => {
  const work = failing([commitConflict, prismaConflict, commitConflict]);
  const { wait, waits } = recordedWaits();
  assert.equal(await withRetry(work.attempt, wait), "saved");
  assert.equal(waits.length, 3);
  waits.forEach((ms, index) => {
    assert.ok(ms >= 0 && ms < BASE_DELAY_MS * 2 ** index, `wait ${index + 1} was ${ms} ms`);
  });
});

test("after the last attempt the database is busy, with the last error as cause", async () => {
  const work = failing(Array(MAX_ATTEMPTS + 1).fill(commitConflict));
  const { wait, waits } = recordedWaits();
  await assert.rejects(
    withRetry(work.attempt, wait),
    (error) => error instanceof DatabaseBusyError && error.cause === commitConflict,
  );
  assert.equal(work.calls(), MAX_ATTEMPTS);
  assert.equal(waits.length, MAX_ATTEMPTS - 1);
});

test("any other error is thrown at once, unchanged and with no wait", async () => {
  const notWatched = new Error("not_watched");
  const work = failing([notWatched]);
  const { wait, waits } = recordedWaits();
  await assert.rejects(withRetry(work.attempt, wait), (error) => error === notWatched);
  assert.equal(work.calls(), 1);
  assert.deepEqual(waits, []);
});

test("the wait is random, from 0 up to a limit that doubles at each try", () => {
  assert.equal(backoffDelay(1, () => 0), 0);
  assert.deepEqual(
    [1, 2, 3, 4].map((tries) => backoffDelay(tries, () => 0.999)),
    [19, 39, 79, 159],
  );
});

test("only cancellations count as retryable", () => {
  assert.equal(isRetryable(prismaConflict), true);
  assert.equal(isRetryable(commitConflict), true);
  assert.equal(isRetryable(deadlock), true);
  assert.equal(isRetryable(uniqueRace), true);
  assert.equal(isRetryable({ code: "P2025" }), false);
  assert.equal(isRetryable(adapterError("23505", "UniqueConstraintViolation")), false);
  assert.equal(isRetryable(new Error("P2034")), false);
  assert.equal(isRetryable({ cause: null }), false);
  assert.equal(isRetryable(null), false);
  assert.equal(isRetryable("P2034"), false);
});
