import assert from "node:assert/strict";
import { test } from "node:test";
import { withApiKey, type ApiKeyStore } from "../src/lib/api/api-key-auth";
import { hashApiKey } from "../src/lib/api/api-keys";
import { RATE_LIMIT } from "../src/lib/api/rate-limit";

// withApiKey (#45) + rate limit (#46). A fake store stands in for the database.
// The limit counts per user (the key's owner), over all of their keys.
// Each test uses its own users, because the app's limiter is shared.

type Row = { id: number; userId: string };

// A store that knows these keys and remembers which key ids got markUsed.
function fakeStore(keys: Record<string, Row>) {
  const markUsed: number[] = [];
  const store: ApiKeyStore = {
    async findByHash(keyHash) {
      for (const [key, row] of Object.entries(keys)) {
        if (hashApiKey(key) === keyHash) return row;
      }
      return null;
    },
    async markUsed(id) {
      markUsed.push(id);
    },
  };
  return { store, markUsed };
}

function call(route: (req: Request, ctx: unknown) => Promise<Response>, key?: string) {
  const headers = key ? { "x-api-key": key } : undefined;
  return route(new Request("https://localhost/api/lists", { headers }), {});
}

const ok = async () => Response.json({ ok: true });

test("the 61st request of a user answers 429 and the handler does not run", async () => {
  let runs = 0;
  const route = withApiKey(async () => {
    runs++;
    return Response.json({ ok: true });
  }, fakeStore({ juno_key_a: { id: 101, userId: "user-a" } }).store);

  for (let i = 1; i <= RATE_LIMIT; i++) {
    const response = await call(route, "juno_key_a");
    assert.equal(response.status, 200, `request ${i}`);
    assert.equal(response.headers.get("X-RateLimit-Remaining"), String(RATE_LIMIT - i));
  }

  const refused = await call(route, "juno_key_a");
  assert.equal(refused.status, 429);
  assert.ok(Number(refused.headers.get("Retry-After")) >= 1);
  assert.equal(refused.headers.get("Cache-Control"), "no-store");
  const body = (await refused.json()) as { errors: Record<string, string> };
  assert.match(body.errors._, /^Too many requests/);
  assert.equal(runs, RATE_LIMIT);
});

test("a refused request does not update lastUsedAt", async () => {
  const { store, markUsed } = fakeStore({ juno_key_e: { id: 105, userId: "user-e" } });
  const route = withApiKey(ok, store);

  for (let i = 0; i < RATE_LIMIT; i++) await call(route, "juno_key_e");
  assert.equal(markUsed.length, RATE_LIMIT); // once per accepted request

  assert.equal((await call(route, "juno_key_e")).status, 429);
  assert.equal(markUsed.length, RATE_LIMIT); // the 61st did not call markUsed
});

test("two keys of the same user share the 60 requests", async () => {
  const { store, markUsed } = fakeStore({
    juno_key_f1: { id: 106, userId: "user-f" },
    juno_key_f2: { id: 107, userId: "user-f" },
  });
  const route = withApiKey(ok, store);

  for (let i = 1; i <= RATE_LIMIT / 2; i++) {
    assert.equal((await call(route, "juno_key_f1")).status, 200, `key 1, request ${i}`);
    assert.equal((await call(route, "juno_key_f2")).status, 200, `key 2, request ${i}`);
  }

  // 30 + 30 = 60: the next request is refused, whichever key sends it.
  assert.equal((await call(route, "juno_key_f1")).status, 429);
  assert.equal((await call(route, "juno_key_f2")).status, 429);

  // lastUsedAt is still per key: each key was marked for its own 30 requests.
  assert.equal(markUsed.filter((id) => id === 106).length, RATE_LIMIT / 2);
  assert.equal(markUsed.filter((id) => id === 107).length, RATE_LIMIT / 2);
});

test("70 parallel requests with two keys of one user: exactly 60 pass", async () => {
  let runs = 0;
  const route = withApiKey(async () => {
    runs++;
    return Response.json({ ok: true });
  }, fakeStore({
    juno_key_g1: { id: 108, userId: "user-g" },
    juno_key_g2: { id: 109, userId: "user-g" },
  }).store);

  // All 70 start at once: the store lookups interleave, as with real parallel requests.
  const responses = await Promise.all(
    Array.from({ length: 70 }, (_, i) => call(route, i % 2 === 0 ? "juno_key_g1" : "juno_key_g2")),
  );
  const codes = responses.map((response) => response.status);

  assert.equal(codes.filter((code) => code === 200).length, RATE_LIMIT);
  assert.equal(codes.filter((code) => code === 429).length, 70 - RATE_LIMIT);
  assert.equal(runs, RATE_LIMIT);
});

test("another user still works while one is limited", async () => {
  const route = withApiKey(ok, fakeStore({
    juno_key_b: { id: 102, userId: "user-b" },
    juno_key_c: { id: 103, userId: "user-c" },
  }).store);
  for (let i = 0; i < RATE_LIMIT; i++) await call(route, "juno_key_b");
  assert.equal((await call(route, "juno_key_b")).status, 429);

  const other = await call(route, "juno_key_c");
  assert.equal(other.status, 200);
  assert.equal(other.headers.get("X-RateLimit-Remaining"), String(RATE_LIMIT - 1));
});

test("requests without a valid key answer 401 and do not use the limit", async () => {
  const route = withApiKey(ok, fakeStore({ juno_key_d: { id: 104, userId: "user-d" } }).store);
  for (let i = 0; i < RATE_LIMIT + 5; i++) {
    assert.equal((await call(route)).status, 401);
    assert.equal((await call(route, "juno_wrong")).status, 401);
  }
  const response = await call(route, "juno_key_d");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-RateLimit-Remaining"), String(RATE_LIMIT - 1));
});
