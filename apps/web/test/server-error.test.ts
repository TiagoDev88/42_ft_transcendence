// Unit tests of the 5xx answer of the Product Base routes (#217): a busy
// database answers 503, anything else 500, and neither body says why.
// The console is mocked, so the expected logs do not fill the test output.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { serverErrorResponse } from "../src/lib/api/server-error";
import { DatabaseBusyError } from "../src/lib/services/retry";

test("a busy database answers 503 and is logged as a warning", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const answer = serverErrorResponse("POST /api/me/lists/[status]/movies", new DatabaseBusyError({ code: "P2034" }));
  assert.equal(answer.status, 503);
  assert.deepEqual(await answer.json(), { errors: { _: "Too many requests, try again later" } });
  assert.equal(warn.mock.callCount(), 1);
});

test("any other failure answers 500 and is logged as an error", async (t) => {
  const error = t.mock.method(console, "error", () => {});
  const answer = serverErrorResponse("GET /api/me/lists", new Error("database down"));
  assert.equal(answer.status, 500);
  assert.deepEqual(await answer.json(), { errors: { _: "Something went wrong" } });
  assert.equal(error.mock.callCount(), 1);
});
