import assert from "node:assert/strict";
import { test } from "node:test";
import { withApiKey, type ApiKeyOwner, type ApiKeyStore } from "../src/lib/api/api-key-auth";
import { hashApiKey } from "../src/lib/api/api-keys";

// API key middleware (#45). A fake store stands in for the database, so these
// tests need no Postgres. The real queries are covered by the smoke test.

const KEY = "juno_test-key-for-the-unit-tests";
const ROW = { id: 7, userId: "11111111-1111-1111-1111-111111111111" };

// A store that knows one key (KEY) and remembers the calls it gets.
function fakeStore() {
  const calls = { findByHash: [] as string[], markUsed: [] as number[] };
  const store: ApiKeyStore = {
    async findByHash(keyHash) {
      calls.findByHash.push(keyHash);
      return keyHash === hashApiKey(KEY) ? ROW : null;
    },
    async markUsed(id) {
      calls.markUsed.push(id);
    },
  };
  return { store, calls };
}

// A handler that remembers what it got and answers 200.
function spyHandler() {
  const seen: { owner: ApiKeyOwner; ctx: unknown }[] = [];
  const handler = async (_req: Request, owner: ApiKeyOwner, ctx: unknown) => {
    seen.push({ owner, ctx });
    return Response.json({ ok: true });
  };
  return { handler, seen };
}

function request(headers: Record<string, string> = {}): Request {
  return new Request("https://localhost/api/test", { headers });
}

test("no x-api-key header: 401, the handler does not run", async () => {
  const { store, calls } = fakeStore();
  const { handler, seen } = spyHandler();

  const res = await withApiKey(handler, store)(request(), {});

  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { errors: { "_": "Send your API key in the x-api-key header" } });
  assert.equal(seen.length, 0);
  assert.equal(calls.findByHash.length, 0); // no database query for an empty header
});

test("blank x-api-key header: 401", async () => {
  const { store } = fakeStore();
  const { handler, seen } = spyHandler();

  const res = await withApiKey(handler, store)(request({ "x-api-key": "   " }), {});

  assert.equal(res.status, 401);
  assert.equal(seen.length, 0);
});

test("unknown key: 401, the handler does not run, lastUsedAt is not touched", async () => {
  const { store, calls } = fakeStore();
  const { handler, seen } = spyHandler();

  const res = await withApiKey(handler, store)(request({ "x-api-key": "juno_wrong" }), {});

  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { errors: { "_": "Invalid API key" } });
  assert.equal(seen.length, 0);
  assert.equal(calls.markUsed.length, 0);
});

test("valid key: the handler gets the owner and its answer is returned", async () => {
  const { store } = fakeStore();
  const { handler, seen } = spyHandler();

  const res = await withApiKey(handler, store)(request({ "x-api-key": KEY }), {});

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.deepEqual(seen[0]?.owner, { userId: ROW.userId, apiKeyId: ROW.id });
});

test("valid key: lastUsedAt is updated for that key", async () => {
  const { store, calls } = fakeStore();
  const { handler } = spyHandler();

  await withApiKey(handler, store)(request({ "x-api-key": KEY }), {});

  assert.deepEqual(calls.markUsed, [ROW.id]);
});

test("the store is searched by the hash, never by the key itself", async () => {
  const { store, calls } = fakeStore();
  const { handler } = spyHandler();

  await withApiKey(handler, store)(request({ "x-api-key": KEY }), {});

  assert.deepEqual(calls.findByHash, [hashApiKey(KEY)]);
  assert.notEqual(calls.findByHash[0], KEY);
});

test("the header name is not case-sensitive", async () => {
  const { store } = fakeStore();
  const { handler } = spyHandler();

  const res = await withApiKey(handler, store)(request({ "X-API-Key": KEY }), {});

  assert.equal(res.status, 200);
});

test("the route context reaches the handler", async () => {
  const { store } = fakeStore();
  const { handler, seen } = spyHandler();
  const ctx = { params: Promise.resolve({ status: "watched" }) };

  await withApiKey(handler, store)(request({ "x-api-key": KEY }), ctx);

  assert.equal(seen[0]?.ctx, ctx);
});

test("every response has Cache-Control: no-store, errors included", async () => {
  const { store } = fakeStore();
  const { handler } = spyHandler();
  const wrapped = withApiKey(handler, store);

  const ok = await wrapped(request({ "x-api-key": KEY }), {});
  const missing = await wrapped(request(), {});
  const wrong = await wrapped(request({ "x-api-key": "juno_wrong" }), {});

  assert.equal(ok.headers.get("Cache-Control"), "no-store");
  assert.equal(missing.headers.get("Cache-Control"), "no-store");
  assert.equal(wrong.headers.get("Cache-Control"), "no-store");
});

test("a session cookie without a key is not enough", async () => {
  const { store } = fakeStore();
  const { handler, seen } = spyHandler();

  const res = await withApiKey(handler, store)(request({ cookie: "better-auth.session_token=abc" }), {});

  assert.equal(res.status, 401);
  assert.equal(seen.length, 0);
});
