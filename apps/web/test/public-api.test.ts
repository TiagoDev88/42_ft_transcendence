import assert from "node:assert/strict";
import { test } from "node:test";
import type { AllLists, ListItem, ListStatus, Paginated } from "@juno/shared";
import { withApiKey, type ApiKeyStore } from "../src/lib/api/api-key-auth";
import { hashApiKey } from "../src/lib/api/api-keys";
import {
  allListsHandler,
  listHandler,
  type PublicApiData,
} from "../src/lib/api/public-api";

// The GET routes of the Public API (#47), wired as in the route files:
// withApiKey(handler). Fakes stand in for the database; the real queries
// (and two real users) are covered by scripts/smoke/public-api.sh.

const KEY_A = "juno_test-key-of-user-a";
const KEY_B = "juno_test-key-of-user-b";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

// Two users, one key each. A revoked key is simply not in the store.
const store: ApiKeyStore = {
  async findByHash(keyHash) {
    if (keyHash === hashApiKey(KEY_A)) return { id: 1, userId: USER_A };
    if (keyHash === hashApiKey(KEY_B)) return { id: 2, userId: USER_B };
    return null;
  },
  async markUsed() {},
};

const EMPTY: AllLists = { lists: { to_be_watched: [], watching: [], watched: [], dropped: [] } };

// Fake data that remembers every call: which user and which arguments.
function fakeData(overrides: Partial<PublicApiData> = {}) {
  const calls: { fn: string; args: unknown[] }[] = [];
  const data: PublicApiData = {
    async getAllLists(...args) {
      calls.push({ fn: "getAllLists", args });
      return EMPTY;
    },
    async getListPage(...args): Promise<Paginated<ListItem>> {
      calls.push({ fn: "getListPage", args });
      return { page: args[2], totalPages: 0, totalResults: 0, results: [] };
    },
    ...overrides,
  };
  return { data, calls };
}

function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://localhost${path}`, { headers });
}

const listCtx = (status: string) => ({ params: Promise.resolve({ status }) });

// ---------------------------------------------------------------------------
// The key decides whose data (IDOR)
// ---------------------------------------------------------------------------

test("GET /api/lists: the data is the key owner's", async () => {
  const { data, calls } = fakeData();
  const res = await withApiKey(allListsHandler(data), store)(get("/api/lists", { "x-api-key": KEY_B }), {});

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), EMPTY);
  assert.deepEqual(calls, [{ fn: "getAllLists", args: [USER_B] }]);
});

test("GET /api/lists/{status}: a user id in the query string is ignored", async () => {
  const { data, calls } = fakeData();
  const res = await withApiKey(listHandler(data), store)(
    get(`/api/lists/watched?userId=${USER_B}&user=${USER_B}`, { "x-api-key": KEY_A }),
    listCtx("watched"),
  );

  assert.equal(res.status, 200);
  assert.deepEqual(calls, [{ fn: "getListPage", args: [USER_A, "watched", 1] }]);
});

// ---------------------------------------------------------------------------
// No key, wrong or revoked key, session cookie only: 401, no data read
// ---------------------------------------------------------------------------

const routes = [
  { name: "GET /api/lists", run: (d: PublicApiData, h: Record<string, string>) => withApiKey(allListsHandler(d), store)(get("/api/lists", h), {}) },
  { name: "GET /api/lists/{status}", run: (d: PublicApiData, h: Record<string, string>) => withApiKey(listHandler(d), store)(get("/api/lists/watched", h), listCtx("watched")) },
];

for (const route of routes) {
  for (const [why, headers] of [
    ["no key", {}],
    ["a revoked (unknown) key", { "x-api-key": "juno_revoked-or-wrong" }],
    ["only a session cookie", { cookie: "__Secure-better-auth.session_token=abc" }],
  ] as const) {
    test(`${route.name} with ${why}: 401, no data read, no-store`, async () => {
      const { data, calls } = fakeData();
      const res = await route.run(data, headers);

      assert.equal(res.status, 401);
      assert.equal(res.headers.get("Cache-Control"), "no-store");
      assert.deepEqual(calls, []);
    });
  }

  test(`${route.name} success: Cache-Control no-store`, async () => {
    const { data } = fakeData();
    const res = await route.run(data, { "x-api-key": KEY_A });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Cache-Control"), "no-store");
  });

  test(`${route.name}: a database error answers 500 without details`, async () => {
    const boom = async () => {
      throw new Error("connection to 10.0.0.5:5432 refused");
    };
    const { data } = fakeData({ getAllLists: boom, getListPage: boom });
    const original = console.error;
    console.error = () => {}; // the route logs it; keep the test output clean
    try {
      const res = await route.run(data, { "x-api-key": KEY_A });
      assert.equal(res.status, 500);
      assert.deepEqual(await res.json(), { errors: { "_": "Something went wrong" } });
      assert.equal(res.headers.get("Cache-Control"), "no-store");
    } finally {
      console.error = original;
    }
  });
}

// ---------------------------------------------------------------------------
// GET /api/lists/{status}: status and page
// ---------------------------------------------------------------------------

for (const status of ["to_be_watched", "watching", "watched", "dropped"] satisfies ListStatus[]) {
  test(`GET /api/lists/${status}: 200`, async () => {
    const { data, calls } = fakeData();
    const res = await withApiKey(listHandler(data), store)(get(`/api/lists/${status}`, { "x-api-key": KEY_A }), listCtx(status));

    assert.equal(res.status, 200);
    assert.deepEqual(calls[0]?.args, [USER_A, status, 1]);
  });
}

for (const status of ["favourites", "WATCHED", "watched ", "", "__proto__", "x".repeat(5000)]) {
  test(`GET /api/lists/{status} with status ${JSON.stringify(status.slice(0, 20))}: 400, no data read`, async () => {
    const { data, calls } = fakeData();
    const res = await withApiKey(listHandler(data), store)(get("/api/lists/x", { "x-api-key": KEY_A }), listCtx(status));

    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { errors: { status: "Unknown list" } });
    assert.deepEqual(calls, []);
  });
}

test("GET /api/lists/{status}?page=3: asks for page 3", async () => {
  const { data, calls } = fakeData();
  const res = await withApiKey(listHandler(data), store)(get("/api/lists/watched?page=3", { "x-api-key": KEY_A }), listCtx("watched"));

  assert.equal(res.status, 200);
  assert.deepEqual(calls[0]?.args, [USER_A, "watched", 3]);
});

for (const page of ["0", "-1", "abc", "1.5", "1001", "99999999999999999999"]) {
  test(`GET /api/lists/{status}?page=${page}: 400`, async () => {
    const { data, calls } = fakeData();
    const res = await withApiKey(listHandler(data), store)(
      get(`/api/lists/watched?page=${page}`, { "x-api-key": KEY_A }),
      listCtx("watched"),
    );

    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { errors: { page: "Must be a whole number from 1" } });
    assert.deepEqual(calls, []);
  });
}

test("GET /api/lists/{status}: a wrong status and page give both errors", async () => {
  const { data } = fakeData();
  const res = await withApiKey(listHandler(data), store)(get("/api/lists/x?page=0", { "x-api-key": KEY_A }), listCtx("nope"));

  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys((await res.json()).errors).sort(), ["page", "status"]);
});
