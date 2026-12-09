import assert from "node:assert/strict";
import { test } from "node:test";
import type { AllLists, ListItem, ListStatus, MovieDetails, Paginated } from "@juno/shared";
import { withApiKey, type ApiKeyStore } from "../src/lib/api/api-key-auth";
import { hashApiKey } from "../src/lib/api/api-keys";
import {
  allListsHandler,
  listHandler,
  movieHandler,
  type PublicApiData,
} from "../src/lib/api/public-api";
import { DatabaseBusyError } from "../src/lib/services/retry";
import { TmdbError } from "../src/lib/tmdb-api/errors";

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

// What the movie page service (#217) answers: TMDB data plus the user's own
// status and rating. The fake builds them from the userId it receives, so a
// test can see whose status and rating came back.
function movieFor(userId: string, tmdbId: number): MovieDetails {
  return {
    tmdbId,
    title: "Inception",
    originalTitle: "Inception",
    posterPath: null,
    backdropPath: null,
    releaseDate: "2010-07-15",
    voteAverage: 8.4,
    overview: null,
    runtimeMinutes: 148,
    genres: [{ id: 878, name: "Science Fiction" }],
    directors: ["Christopher Nolan"],
    cast: [],
    junoRating: { average: 3, count: 2 },
    myStatus: userId === USER_A ? "watching" : "watched",
    myRating: userId === USER_A ? 4 : 2,
  };
}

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
    async getMovieDetails(...args) {
      calls.push({ fn: "getMovieDetails", args });
      return movieFor(args[0], args[1]);
    },
    ...overrides,
  };
  return { data, calls };
}

function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://localhost${path}`, { headers });
}

const listCtx = (status: string) => ({ params: Promise.resolve({ status }) });
const movieCtx = (tmdbId: string) => ({ params: Promise.resolve({ tmdbId }) });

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

for (const [key, user] of [[KEY_A, USER_A], [KEY_B, USER_B]] as const) {
  test(`GET /api/movies/{tmdbId}: myStatus and myRating are the key owner's (${user === USER_A ? "A" : "B"})`, async () => {
    const { data, calls } = fakeData();
    const other = user === USER_A ? USER_B : USER_A;
    const res = await withApiKey(movieHandler(data), store)(
      get(`/api/movies/27205?userId=${other}`, { "x-api-key": key, cookie: "__Secure-better-auth.session_token=other" }),
      movieCtx("27205"),
    );

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), movieFor(user, 27205));
    assert.deepEqual(calls, [{ fn: "getMovieDetails", args: [user, 27205] }]);
  });
}

// ---------------------------------------------------------------------------
// No key, wrong or revoked key, session cookie only: 401, no data read
// ---------------------------------------------------------------------------

const routes = [
  { name: "GET /api/lists", run: (d: PublicApiData, h: Record<string, string>) => withApiKey(allListsHandler(d), store)(get("/api/lists", h), {}) },
  { name: "GET /api/lists/{status}", run: (d: PublicApiData, h: Record<string, string>) => withApiKey(listHandler(d), store)(get("/api/lists/watched", h), listCtx("watched")) },
  { name: "GET /api/movies/{tmdbId}", run: (d: PublicApiData, h: Record<string, string>) => withApiKey(movieHandler(d), store)(get("/api/movies/27205", h), movieCtx("27205")) },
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
    const { data } = fakeData({ getAllLists: boom, getListPage: boom, getMovieDetails: boom });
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

  test(`${route.name}: a busy database answers 503, not 500`, async (t) => {
    t.mock.method(console, "warn", () => {}); // serverErrorResponse logs it as a warning
    const busy = async () => {
      throw new DatabaseBusyError({ code: "P2034" });
    };
    const { data } = fakeData({ getAllLists: busy, getListPage: busy, getMovieDetails: busy });
    const res = await route.run(data, { "x-api-key": KEY_A });

    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { errors: { "_": "Too many requests, try again later" } });
    assert.equal(res.headers.get("Cache-Control"), "no-store");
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

// ---------------------------------------------------------------------------
// GET /api/movies/{tmdbId}: tmdbId and TMDB errors
// ---------------------------------------------------------------------------

for (const tmdbId of ["abc", "0", "-5", "1.5", "027205", "99999999999", "2147483648", " 1", "1e3", ""]) {
  test(`GET /api/movies/${JSON.stringify(tmdbId)}: 400 before any TMDB call`, async () => {
    const { data, calls } = fakeData();
    const res = await withApiKey(movieHandler(data), store)(get("/api/movies/x", { "x-api-key": KEY_A }), movieCtx(tmdbId));

    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { errors: { tmdbId: "Invalid TMDB id" } });
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(calls, []);
  });
}

test("GET /api/movies/2147483647: the largest int32 is a valid id", async () => {
  const { data, calls } = fakeData();
  const res = await withApiKey(movieHandler(data), store)(get("/api/movies/2147483647", { "x-api-key": KEY_A }), movieCtx("2147483647"));

  assert.equal(res.status, 200);
  assert.deepEqual(calls, [{ fn: "getMovieDetails", args: [USER_A, 2147483647] }]);
});

for (const [kind, tmdbStatus, status, body] of [
  ["not_found", 404, 404, { tmdbId: "Movie not found" }],
  ["unavailable", null, 502, { "_": "Catalog unavailable, try again" }],
  ["busy", 429, 503, { "_": "Too many requests, try again later" }],
] as const) {
  test(`GET /api/movies/{tmdbId}: TMDB ${kind} answers ${status}, as on the website`, async () => {
    const { data } = fakeData({
      async getMovieDetails() {
        throw new TmdbError(kind, "/movie/27205", tmdbStatus);
      },
    });
    const res = await withApiKey(movieHandler(data), store)(get("/api/movies/27205", { "x-api-key": KEY_A }), movieCtx("27205"));

    assert.equal(res.status, status);
    assert.deepEqual(await res.json(), { errors: body });
    assert.equal(res.headers.get("Cache-Control"), "no-store");
  });
}
