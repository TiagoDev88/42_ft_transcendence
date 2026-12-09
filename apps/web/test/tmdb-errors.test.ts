// Unit tests of the TMDB error mapping (#172, using_tmdb.md section 11).
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TmdbError, errorKindFromStatus, isTransient, settleTmdb, unwrapTmdb } from "../src/lib/tmdb-api/errors";

test("404 means the movie does not exist", () => {
  assert.equal(errorKindFromStatus(404), "not_found");
});

test("429 means too many requests", () => {
  assert.equal(errorKindFromStatus(429), "busy");
});

test("our rejected token (401) is unavailable, never a 401 for the browser", () => {
  assert.equal(errorKindFromStatus(401), "unavailable");
});

test("TMDB failures and bugs in our request are unavailable", () => {
  for (const status of [400, 500, 502, 503, 504]) {
    assert.equal(errorKindFromStatus(status), "unavailable", `status ${status}`);
  }
});

test("TmdbError keeps the kind, the path and the status", () => {
  const error = new TmdbError("not_found", "/movie/999999999", 404);
  assert.ok(error instanceof Error);
  assert.equal(error.name, "TmdbError");
  assert.equal(error.kind, "not_found");
  assert.equal(error.path, "/movie/999999999");
  assert.equal(error.status, 404);
  assert.equal(error.message, "TMDB 404 on /movie/999999999");
});

test("TmdbError without an answer says so in its message", () => {
  const error = new TmdbError("unavailable", "/search/movie", null);
  assert.equal(error.status, null);
  assert.equal(error.message, "TMDB no answer on /search/movie");
});

test("a cloned TmdbError loses its class, the reason for settleTmdb", () => {
  const clone = structuredClone(new TmdbError("not_found", "/movie/999999999", 404));
  assert.equal(clone instanceof TmdbError, false);
});

test("settleTmdb gives back the value of a successful call", async () => {
  assert.deepEqual(await settleTmdb(Promise.resolve({ id: 27205 })), { ok: true, value: { id: 27205 } });
});

test("a TmdbError survives the cache as data and comes back as a real TmdbError", async () => {
  const failing = Promise.reject(new TmdbError("busy", "/movie/27205", 429));
  const outcome = structuredClone(await settleTmdb(failing));

  assert.throws(
    () => unwrapTmdb(outcome),
    (error) =>
      error instanceof TmdbError &&
      error.kind === "busy" &&
      error.path === "/movie/27205" &&
      error.status === 429,
  );
});

test("settleTmdb does not hide a bug: other errors are thrown unchanged", async () => {
  const bug = new TypeError("cannot read properties of undefined");
  await assert.rejects(settleTmdb(Promise.reject(bug)), (error) => error === bug);
});

test("unwrapTmdb gives back the value of a successful outcome", () => {
  assert.equal(unwrapTmdb({ ok: true, value: "Inception" }), "Inception");
});

test("only a missing movie is a lasting answer: the other failures are transient", () => {
  const failure = (kind: TmdbError["kind"]) => ({ kind, path: "/movie/1", status: null });
  assert.equal(isTransient(failure("not_found")), false);
  assert.equal(isTransient(failure("unavailable")), true);
  assert.equal(isTransient(failure("busy")), true);
});
