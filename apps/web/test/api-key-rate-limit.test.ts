import assert from "node:assert/strict";
import { test } from "node:test";
import { withApiKey, type ApiKeyStore } from "../src/lib/api/api-key-auth";
import { hashApiKey } from "../src/lib/api/api-keys";
import { RATE_LIMIT } from "../src/lib/api/rate-limit";

// withApiKey (#45) + rate limit (#46). A fake store stands in for the database.
// Each test uses its own key ids, because the app's limiter is shared.

// A store that knows these keys and remembers which ids got markUsed.
function fakeStore(keys: Record<string, number>) {
  const markUsed: number[] = [];
  const store: ApiKeyStore = {
    async findByHash(keyHash) {
      for (const [key, id] of Object.entries(keys)) {
        if (hashApiKey(key) === keyHash) return { id, userId: "11111111-1111-1111-1111-111111111111" };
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

test("the 61st request of a key answers 429 and the handler does not run", async () => {
  let runs = 0;
  const route = withApiKey(async () => {
    runs++;
    return Response.json({ ok: true });
  }, fakeStore({ juno_key_a: 101 }).store);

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
  const { store, markUsed } = fakeStore({ juno_key_e: 105 });
  const route = withApiKey(async () => Response.json({ ok: true }), store);

  for (let i = 0; i < RATE_LIMIT; i++) await call(route, "juno_key_e");
  assert.equal(markUsed.length, RATE_LIMIT); // once per accepted request

  assert.equal((await call(route, "juno_key_e")).status, 429);
  assert.equal(markUsed.length, RATE_LIMIT); // the 61st did not call markUsed
});

test("another key still works while one is limited", async () => {
  const route = withApiKey(async () => Response.json({ ok: true }), fakeStore({ juno_key_b: 102, juno_key_c: 103 }).store);
  for (let i = 0; i <= RATE_LIMIT; i++) await call(route, "juno_key_b");
  assert.equal((await call(route, "juno_key_b")).status, 429);
  assert.equal((await call(route, "juno_key_c")).status, 200);
});

test("requests without a valid key answer 401 and do not use the limit", async () => {
  const route = withApiKey(async () => Response.json({ ok: true }), fakeStore({ juno_key_d: 104 }).store);
  for (let i = 0; i < RATE_LIMIT + 5; i++) {
    assert.equal((await call(route)).status, 401);
    assert.equal((await call(route, "juno_wrong")).status, 401);
  }
  const response = await call(route, "juno_key_d");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-RateLimit-Remaining"), String(RATE_LIMIT - 1));
});
