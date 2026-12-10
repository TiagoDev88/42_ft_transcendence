import assert from "node:assert/strict";
import { test } from "node:test";
import type { AllLists, ListItem, ListStatus, MovieDetails, Paginated, RatingValue } from "@juno/shared";
import { withApiKey, type ApiKeyStore } from "../src/lib/api/api-key-auth";
import { hashApiKey } from "../src/lib/api/api-keys";
import { createRateLimiter } from "../src/lib/api/rate-limit";
import {
  addToListHandler,
  allListsHandler,
  listHandler,
  movieHandler,
  rateMovieHandler,
  removeFromListHandler,
  removeRatingHandler,
  type PublicApiData,
} from "../src/lib/api/public-api";
import { ListError } from "../src/lib/services/lists";
import { RatingError } from "../src/lib/services/ratings";
import { DatabaseBusyError } from "../src/lib/services/retry";
import { TmdbError } from "../src/lib/tmdb-api/errors";

// The routes of the Public API (GETs #47, writes #48), wired as in the route files:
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

// A new limiter (60 per minute) for each request, so this file does not hit
// the app's shared one: the limit itself is tested in api-key-rate-limit.test.ts.
const ownLimiter = () => createRateLimiter().check;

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

// What the list service answers after a POST.
function itemFor(tmdbId: number, status: ListStatus): ListItem {
  return {
    tmdbId,
    title: "Inception",
    posterPath: null,
    backdropPath: null,
    releaseDate: "2010-07-15",
    genreIds: [878],
    runtimeMinutes: 148,
    status,
    watchedAt: null,
    updatedAt: "2026-12-09T10:00:00.000Z",
    myRating: null,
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
    async addToList(...args) {
      calls.push({ fn: "addToList", args });
      return { item: itemFor(args[2], args[1]), change: "created" };
    },
    async removeFromList(...args) {
      calls.push({ fn: "removeFromList", args });
    },
    async rateMovie(...args) {
      calls.push({ fn: "rateMovie", args });
      return { tmdbId: args[1], value: args[2] };
    },
    async removeRating(...args) {
      calls.push({ fn: "removeRating", args });
    },
    ...overrides,
  };
  return { data, calls };
}

function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://localhost${path}`, { headers });
}

/** A write request. `body` is sent as JSON unless it is already text. */
function send(method: string, path: string, headers: Record<string, string> = {}, body?: unknown): Request {
  return new Request(`https://localhost${path}`, {
    method,
    headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

const listCtx = (status: string) => ({ params: Promise.resolve({ status }) });
const movieCtx = (tmdbId: string) => ({ params: Promise.resolve({ tmdbId }) });
const listMovieCtx = (status: string, tmdbId: string) => ({ params: Promise.resolve({ status, tmdbId }) });

// ---------------------------------------------------------------------------
// The key decides whose data (IDOR)
// ---------------------------------------------------------------------------

test("GET /api/lists: the data is the key owner's", async () => {
  const { data, calls } = fakeData();
  const res = await withApiKey(allListsHandler(data), store, ownLimiter())(get("/api/lists", { "x-api-key": KEY_B }), {});

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), EMPTY);
  assert.deepEqual(calls, [{ fn: "getAllLists", args: [USER_B] }]);
});

test("GET /api/lists/{status}: a user id in the query string is ignored", async () => {
  const { data, calls } = fakeData();
  const res = await withApiKey(listHandler(data), store, ownLimiter())(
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
    const res = await withApiKey(movieHandler(data), store, ownLimiter())(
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
  { name: "GET /api/lists", ok: 200, run: (d: PublicApiData, h: Record<string, string>) => withApiKey(allListsHandler(d), store, ownLimiter())(get("/api/lists", h), {}) },
  { name: "GET /api/lists/{status}", ok: 200, run: (d: PublicApiData, h: Record<string, string>) => withApiKey(listHandler(d), store, ownLimiter())(get("/api/lists/watched", h), listCtx("watched")) },
  { name: "GET /api/movies/{tmdbId}", ok: 200, run: (d: PublicApiData, h: Record<string, string>) => withApiKey(movieHandler(d), store, ownLimiter())(get("/api/movies/27205", h), movieCtx("27205")) },
  { name: "POST /api/lists/{status}/movies", ok: 201, run: (d: PublicApiData, h: Record<string, string>) => withApiKey(addToListHandler(d), store, ownLimiter())(send("POST", "/api/lists/watched/movies", h, { tmdbId: 27205 }), listCtx("watched")) },
  { name: "DELETE /api/lists/{status}/movies/{tmdbId}", ok: 204, run: (d: PublicApiData, h: Record<string, string>) => withApiKey(removeFromListHandler(d), store, ownLimiter())(send("DELETE", "/api/lists/watched/movies/27205", h), listMovieCtx("watched", "27205")) },
  { name: "PUT /api/movies/{tmdbId}/rating", ok: 200, run: (d: PublicApiData, h: Record<string, string>) => withApiKey(rateMovieHandler(d), store, ownLimiter())(send("PUT", "/api/movies/27205/rating", h, { value: 4 }), movieCtx("27205")) },
  { name: "DELETE /api/movies/{tmdbId}/rating", ok: 204, run: (d: PublicApiData, h: Record<string, string>) => withApiKey(removeRatingHandler(d), store, ownLimiter())(send("DELETE", "/api/movies/27205/rating", h), movieCtx("27205")) },
];

// Every data function at once, for the failure tests below.
const ALL_FNS = ["getAllLists", "getListPage", "getMovieDetails", "addToList", "removeFromList", "rateMovie", "removeRating"] as const;
function everyFn(fn: () => Promise<never>): Partial<PublicApiData> {
  return Object.fromEntries(ALL_FNS.map((name) => [name, fn]));
}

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

    assert.equal(res.status, route.ok);
    assert.equal(res.headers.get("Cache-Control"), "no-store");
  });

  test(`${route.name}: a database error answers 500 without details`, async () => {
    const boom = async () => {
      throw new Error("connection to 10.0.0.5:5432 refused");
    };
    const { data } = fakeData(everyFn(boom));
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
    const { data } = fakeData(everyFn(busy));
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
    const res = await withApiKey(listHandler(data), store, ownLimiter())(get(`/api/lists/${status}`, { "x-api-key": KEY_A }), listCtx(status));

    assert.equal(res.status, 200);
    assert.deepEqual(calls[0]?.args, [USER_A, status, 1]);
  });
}

for (const status of ["favourites", "WATCHED", "watched ", "", "__proto__", "x".repeat(5000)]) {
  test(`GET /api/lists/{status} with status ${JSON.stringify(status.slice(0, 20))}: 400, no data read`, async () => {
    const { data, calls } = fakeData();
    const res = await withApiKey(listHandler(data), store, ownLimiter())(get("/api/lists/x", { "x-api-key": KEY_A }), listCtx(status));

    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { errors: { status: "Unknown list" } });
    assert.deepEqual(calls, []);
  });
}

test("GET /api/lists/{status}?page=3: asks for page 3", async () => {
  const { data, calls } = fakeData();
  const res = await withApiKey(listHandler(data), store, ownLimiter())(get("/api/lists/watched?page=3", { "x-api-key": KEY_A }), listCtx("watched"));

  assert.equal(res.status, 200);
  assert.deepEqual(calls[0]?.args, [USER_A, "watched", 3]);
});

for (const page of ["0", "-1", "abc", "1.5", "1001", "99999999999999999999"]) {
  test(`GET /api/lists/{status}?page=${page}: 400`, async () => {
    const { data, calls } = fakeData();
    const res = await withApiKey(listHandler(data), store, ownLimiter())(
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
  const res = await withApiKey(listHandler(data), store, ownLimiter())(get("/api/lists/x?page=0", { "x-api-key": KEY_A }), listCtx("nope"));

  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys((await res.json()).errors).sort(), ["page", "status"]);
});

// ---------------------------------------------------------------------------
// GET /api/movies/{tmdbId}: tmdbId and TMDB errors
// ---------------------------------------------------------------------------

for (const tmdbId of ["abc", "0", "-5", "1.5", "027205", "99999999999", "2147483648", " 1", "1e3", ""]) {
  test(`GET /api/movies/${JSON.stringify(tmdbId)}: 400 before any TMDB call`, async () => {
    const { data, calls } = fakeData();
    const res = await withApiKey(movieHandler(data), store, ownLimiter())(get("/api/movies/x", { "x-api-key": KEY_A }), movieCtx(tmdbId));

    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { errors: { tmdbId: "Invalid TMDB id" } });
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(calls, []);
  });
}

test("GET /api/movies/2147483647: the largest int32 is a valid id", async () => {
  const { data, calls } = fakeData();
  const res = await withApiKey(movieHandler(data), store, ownLimiter())(get("/api/movies/2147483647", { "x-api-key": KEY_A }), movieCtx("2147483647"));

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
    const res = await withApiKey(movieHandler(data), store, ownLimiter())(get("/api/movies/27205", { "x-api-key": KEY_A }), movieCtx("27205"));

    assert.equal(res.status, status);
    assert.deepEqual(await res.json(), { errors: body });
    assert.equal(res.headers.get("Cache-Control"), "no-store");
  });
}

// ---------------------------------------------------------------------------
// The writes (#48): POST and DELETE /api/lists/{status}/movies,
// PUT and DELETE /api/movies/{tmdbId}/rating
// ---------------------------------------------------------------------------

const post = (data: PublicApiData, status: string, body: unknown, headers: Record<string, string> = { "x-api-key": KEY_A }) =>
  withApiKey(addToListHandler(data), store, ownLimiter())(send("POST", `/api/lists/${status}/movies`, headers, body), listCtx(status));
const put = (data: PublicApiData, tmdbId: string, body: unknown, headers: Record<string, string> = { "x-api-key": KEY_A }) =>
  withApiKey(rateMovieHandler(data), store, ownLimiter())(send("PUT", `/api/movies/${tmdbId}/rating`, headers, body), movieCtx(tmdbId));
const delList = (data: PublicApiData, status: string, tmdbId: string, key = KEY_A) =>
  withApiKey(removeFromListHandler(data), store, ownLimiter())(send("DELETE", `/api/lists/${status}/movies/${tmdbId}`, { "x-api-key": key }), listMovieCtx(status, tmdbId));
const delRating = (data: PublicApiData, tmdbId: string, key = KEY_A) =>
  withApiKey(removeRatingHandler(data), store, ownLimiter())(send("DELETE", `/api/movies/${tmdbId}/rating`, { "x-api-key": key }), movieCtx(tmdbId));

test("POST /api/lists/{status}/movies: 201 with the ListItem when the movie is new to my lists", async () => {
  const { data, calls } = fakeData();
  const res = await post(data, "watching", { tmdbId: 27205 });

  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), itemFor(27205, "watching"));
  assert.deepEqual(calls, [{ fn: "addToList", args: [USER_A, "watching", 27205] }]);
});

for (const change of ["updated", "unchanged"] as const) {
  test(`POST /api/lists/{status}/movies: 200 when the service says "${change}" (moved, or already there)`, async () => {
    const { data } = fakeData({
      async addToList(_u, status, tmdbId) {
        return { item: itemFor(tmdbId, status), change };
      },
    });
    const res = await post(data, "watched", { tmdbId: 27205 });

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), itemFor(27205, "watched"));
  });
}

test("the writes use the key owner: a userId or status in the body, or another session cookie, change nothing", async () => {
  const { data, calls } = fakeData();
  const cookie = "__Secure-better-auth.session_token=someone-else";
  await post(data, "watched", { tmdbId: 27205, userId: USER_A, status: "dropped" }, { "x-api-key": KEY_B, cookie });
  await put(data, "27205", { value: 3, userId: USER_A, tmdbId: 1 }, { "x-api-key": KEY_B, cookie });
  await delList(data, "watched", "27205", KEY_B);
  await delRating(data, "27205", KEY_B);

  assert.deepEqual(calls, [
    { fn: "addToList", args: [USER_B, "watched", 27205] },
    { fn: "rateMovie", args: [USER_B, 27205, 3] },
    { fn: "removeFromList", args: [USER_B, "watched", 27205] },
    { fn: "removeRating", args: [USER_B, 27205] },
  ]);
});

for (const [why, run] of [
  ["POST without Content-Type: application/json", (d: PublicApiData) => withApiKey(addToListHandler(d), store, ownLimiter())(new Request("https://localhost/api/lists/watched/movies", { method: "POST", headers: { "x-api-key": KEY_A, "content-type": "text/plain" }, body: "{\"tmdbId\":27205}" }), listCtx("watched"))],
  ["PUT as a form", (d: PublicApiData) => withApiKey(rateMovieHandler(d), store, ownLimiter())(new Request("https://localhost/api/movies/27205/rating", { method: "PUT", headers: { "x-api-key": KEY_A, "content-type": "application/x-www-form-urlencoded" }, body: "value=4" }), movieCtx("27205"))],
] as const) {
  test(`${why}: 415, nothing written`, async () => {
    const { data, calls } = fakeData();
    const res = await run(data);

    assert.equal(res.status, 415);
    assert.deepEqual(await res.json(), { errors: { "_": "Unsupported media type" } });
    assert.deepEqual(calls, []);
  });
}

test("POST and PUT with a body that is not JSON: 400 Invalid JSON, nothing written", async () => {
  const { data, calls } = fakeData();
  for (const res of [await post(data, "watched", "{tmdbId: 27205"), await put(data, "27205", "not json")]) {
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { errors: { "_": "Invalid JSON" } });
  }
  assert.deepEqual(calls, []);
});

for (const [why, status, body, errors] of [
  ["an unknown list", "favourites", { tmdbId: 27205 }, { status: "Unknown list" }],
  ["no tmdbId", "watched", {}, { tmdbId: "Invalid TMDB id" }],
  ["tmdbId as text", "watched", { tmdbId: "27205" }, { tmdbId: "Invalid TMDB id" }],
  ["tmdbId 0", "watched", { tmdbId: 0 }, { tmdbId: "Invalid TMDB id" }],
  ["tmdbId 1.5", "watched", { tmdbId: 1.5 }, { tmdbId: "Invalid TMDB id" }],
  ["tmdbId above int32", "watched", { tmdbId: 99999999999 }, { tmdbId: "Invalid TMDB id" }],
  ["a JSON array", "watched", [27205], { tmdbId: "Invalid TMDB id" }],
  ["JSON null", "watched", null, { tmdbId: "Invalid TMDB id" }],
  ["both wrong", "WATCHED", { tmdbId: -1 }, { status: "Unknown list", tmdbId: "Invalid TMDB id" }],
] as const) {
  test(`POST /api/lists/{status}/movies with ${why}: 400, nothing written`, async () => {
    const { data, calls } = fakeData();
    const res = await post(data, status, body);

    assert.equal(res.status, 400);
    const json = await res.json();
    for (const [field, message] of Object.entries(errors)) {
      assert.equal(json.errors[field], message, `${field}: ${JSON.stringify(json)}`);
    }
    assert.deepEqual(Object.keys(json.errors).sort(), Object.keys(errors).sort());
    assert.deepEqual(calls, []);
  });
}

for (const [kind, tmdbStatus, status, body] of [
  ["not_found", 404, 404, { tmdbId: "Movie not found" }],
  ["unavailable", null, 502, { "_": "Catalog unavailable, try again" }],
  ["busy", 429, 503, { "_": "Too many requests, try again later" }],
] as const) {
  test(`POST /api/lists/{status}/movies: TMDB ${kind} (movie not stored yet) answers ${status}`, async () => {
    const { data } = fakeData({
      async addToList() {
        throw new TmdbError(kind, "/movie/27205", tmdbStatus);
      },
    });
    const res = await post(data, "watched", { tmdbId: 27205 });

    assert.equal(res.status, status);
    assert.deepEqual(await res.json(), { errors: body });
  });
}

test("DELETE /api/lists/{status}/movies/{tmdbId}: 204 with no body", async () => {
  const { data, calls } = fakeData();
  const res = await delList(data, "dropped", "27205");

  assert.equal(res.status, 204);
  assert.equal(await res.text(), "");
  assert.deepEqual(calls, [{ fn: "removeFromList", args: [USER_A, "dropped", 27205] }]);
});

test("DELETE /api/lists/{status}/movies/{tmdbId}: not in this list (or someone else's movie) answers 404", async () => {
  const { data } = fakeData({
    async removeFromList() {
      throw new ListError("not_in_list");
    },
  });
  const res = await delList(data, "watched", "27205");

  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { errors: { tmdbId: "Movie not in this list" } });
});

for (const [status, tmdbId, fields] of [
  ["favourites", "27205", ["status"]],
  ["watched", "abc", ["tmdbId"]],
  ["watched", "99999999999", ["tmdbId"]],
  ["Watched", "0", ["status", "tmdbId"]],
] as const) {
  test(`DELETE /api/lists/${status}/movies/${tmdbId}: 400 on ${fields.join(" and ")}, nothing removed`, async () => {
    const { data, calls } = fakeData();
    const res = await delList(data, status, tmdbId);

    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys((await res.json()).errors).sort(), [...fields]);
    assert.deepEqual(calls, []);
  });
}

test("PUT /api/movies/{tmdbId}/rating: 200 with MyRating", async () => {
  const { data, calls } = fakeData();
  const res = await put(data, "27205", { value: 5 });

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { tmdbId: 27205, value: 5 });
  assert.deepEqual(calls, [{ fn: "rateMovie", args: [USER_A, 27205, 5] }]);
});

for (const [why, tmdbId, body, fields] of [
  ["no value", "27205", {}, ["value"]],
  ["value 0", "27205", { value: 0 }, ["value"]],
  ["value 6", "27205", { value: 6 }, ["value"]],
  ["value 3.5", "27205", { value: 3.5 }, ["value"]],
  ["value as text", "27205", { value: "4" }, ["value"]],
  ["a bad tmdbId", "abc", { value: 4 }, ["tmdbId"]],
  ["both wrong", "99999999999", { value: 9 }, ["tmdbId", "value"]],
] as const) {
  test(`PUT /api/movies/{tmdbId}/rating with ${why}: 400, nothing written`, async () => {
    const { data, calls } = fakeData();
    const res = await put(data, tmdbId, body);

    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys((await res.json()).errors).sort(), [...fields]);
    assert.deepEqual(calls, []);
  });
}

test("PUT /api/movies/{tmdbId}/rating: a movie I have not watched answers 409", async () => {
  const { data } = fakeData({
    async rateMovie() {
      throw new RatingError("not_watched");
    },
  });
  const res = await put(data, "27205", { value: 4 });

  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { errors: { tmdbId: "Rate a movie after watching it" } });
});

test("DELETE /api/movies/{tmdbId}/rating: 204, and 404 when there is no rating", async () => {
  const ok = fakeData();
  let res = await delRating(ok.data, "27205");
  assert.equal(res.status, 204);
  assert.deepEqual(ok.calls, [{ fn: "removeRating", args: [USER_A, 27205] }]);

  const none = fakeData({
    async removeRating() {
      throw new RatingError("no_rating");
    },
  });
  res = await delRating(none.data, "27205");
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { errors: { tmdbId: "No rating to remove" } });

  res = await delRating(ok.data, "1e3");
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { errors: { tmdbId: "Invalid TMDB id" } });
});

test("a rating value is passed on as the number it is", async () => {
  const { data, calls } = fakeData();
  for (const value of [1, 2, 3, 4, 5] satisfies RatingValue[]) {
    assert.equal((await put(data, "27205", { value })).status, 200);
  }
  assert.deepEqual(calls.map((c) => c.args[2]), [1, 2, 3, 4, 5]);
});
