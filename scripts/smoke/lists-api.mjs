import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { inspect, styleText } from "node:util";

// Acceptance test for the Product Base backend (#209): the movie page (#205),
// the lists (#206), the ratings (#207) and their live feed events (#208).
// Run it through scripts/smoke/lists-api.sh, against a running stack.
//
// Two temporary users, A and B, made friends; B listens to Socket.IO for A's
// activity. Ten more users, with no friends, for the parallel checks. The movie page uses the real TMDB (Inception, 27205; a missing id,
// 999999999). The lists use fake stored movies (TMDB ids from 2100000201, far
// from real ones and from users-api.mjs's), so they also prove that a stored
// movie needs no TMDB. The cache is checked with the TMDB metrics, read inside
// the stack (docs/infra/README.md). Users, their lists, ratings and the fake
// movies are removed before and after the run; real movies stay, as any local
// copy. A TMDB failure (502) and too many requests (503) cannot be caused on
// demand: the unit tests cover them, and the end of the run prints how to
// check the 502 by hand. Colors only in a terminal; NO_COLOR=1 turns them off.

const requireFromRealtime = createRequire(
  new URL("../../apps/realtime/package.json", import.meta.url),
);
const { io: createSocketClient } = requireFromRealtime("socket.io-client");

const origin = process.env.JUNO_TEST_ORIGIN;
if (!origin) {
  throw new Error("JUNO_TEST_ORIGIN is required; run scripts/smoke/lists-api.sh");
}

/** A real TMDB movie. */
const INCEPTION = 27205;

/** A movie TMDB does not have. The id is new in each run, so its cached 404 never comes from an earlier run. */
const MISSING_ON_TMDB = randomInt(900_000_000, 1_000_000_000);

/** Fake stored movies for the lists, ratings and events. */
const [M1, M2, M3, M_CONCURRENT] = [2100000201, 2100000202, 2100000203, 2100000204];

/** A fake id that is neither stored nor on TMDB. */
const NOT_STORED = 2100000299;

/** 13 fake movies for the overview's limit of 12 per list. */
const OVERVIEW_IDS = Array.from({ length: 13 }, (_, i) => 2100000301 + i);

/** The most requests sent at the same moment, and how many times each case runs. */
const CROWD = 10;
const ROUNDS = 5;

/** One fake movie per parallel request, for the parallel checks. */
const CROWD_IDS = Array.from({ length: CROWD }, (_, i) => 2100000401 + i);

/**
 * Real movies, one per user of the crowd, that share genres (action, adventure,
 * science fiction, drama) and that TMDB lists in different orders.
 */
const REAL_IDS = [27205, 157336, 603, 438631, 693134, 76341, 329, 11, 872585, 155];

/** Every fake id, for the cleanup. */
const FAKE_IDS = [M1, M2, M3, M_CONCURRENT, NOT_STORED, ...OVERVIEW_IDS, ...CROWD_IDS];

/** How long to wait for an event that must not arrive. */
const QUIET_MS = 1_500;

/** How long to wait for a TMDB call that Next.js makes in the background to refresh its cache. */
const TMDB_REFRESH_MS = 2_000;

const nonce = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const password = `ListsSmoke-${randomBytes(12).toString("hex")}`;
const suffixes = ["a", "b", ...Array.from({ length: CROWD }, (_, i) => `c${i + 1}`)];
const usernames = suffixes.map((suffix) => `l${nonce}_${suffix}`);
const emails = usernames.map((username) => `${username}@example.com`);
const sockets = [];
let checks = 0;

/** Prints the title of a group of checks. */
function section(title) {
  console.log(`\n${styleText(["bold", "cyan"], title)}`);
}

/** Counts and prints one passed check. */
function pass(message) {
  checks += 1;
  console.log(`  ${styleText("green", "✓")} ${message}`);
}

/** Prints a note that is not a check. */
function info(message) {
  console.log(`  ${styleText("dim", message)}`);
}

/** A value on one line, for error messages. */
function show(value) {
  return inspect(value, { depth: null, breakLength: Infinity, colors: false });
}

/**
 * Checks the HTTP status of a result and counts it.
 * @param result - What {@link request} returned.
 * @param expected - The expected status.
 * @param label - What was asked, for the output.
 */
function expectStatus(result, expected, label) {
  assert.equal(
    result.status,
    expected,
    `${label}: expected HTTP ${expected}, got ${result.status} ${show(result.data)}`,
  );
  pass(`${label} → ${styleText("bold", String(expected))}`);
}

/**
 * Checks that a value equals what is expected and counts it.
 * @param actual - The value found.
 * @param expected - The value expected (compared deeply).
 * @param label - What is checked, for the output.
 */
function expectEqual(actual, expected, label) {
  assert.deepEqual(actual, expected, label);
  pass(`${label} = ${styleText("bold", show(expected))}`);
}

/**
 * Checks a 400 answer and the field names in its errors.
 * @param result - What {@link request} returned.
 * @param fields - The keys expected in `errors`.
 * @param label - What was asked, for the output.
 */
function expectInvalid(result, fields, label) {
  assert.equal(result.status, 400, `${label}: expected 400, got ${result.status} ${show(result.data)}`);
  assert.deepEqual(Object.keys(result.data.errors).sort(), [...fields].sort(), label);
  pass(`${label} → ${styleText("bold", "400")} (${fields.join(", ")})`);
}

/**
 * Sends a request to the stack.
 * @param path - The path, e.g. "/api/me/lists".
 * @param options - `user` (sends its session cookie), `method` and `body` (sent as JSON).
 * @returns The status, the parsed body (or its text) and the headers.
 */
async function request(path, { user, method = "GET", body } = {}) {
  const headers = {};
  if (user) headers.cookie = user.cookie;
  const options = { method, headers };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(new URL(path, origin), options);
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: response.status, data, headers: response.headers };
}

/**
 * Registers one temporary user through the real sign-up (hashed password).
 * @param index - 0 for A, 1 for B, 2 and up for the crowd of the parallel checks.
 * @returns The username and the session cookie.
 */
async function register(index) {
  const result = await request("/api/register", {
    method: "POST",
    body: { username: usernames[index], email: emails[index], password },
  });
  assert.equal(result.status, 201, `register ${usernames[index]}: ${show(result.data)}`);
  const cookie = result.headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .join("; ");
  assert.ok(cookie, `registration of ${usernames[index]} returned no session cookie`);
  return { username: usernames[index], cookie };
}

/**
 * Makes A and B friends through Edgar's friends routes.
 * @param a - The user who sends the request.
 * @param b - The user who accepts it.
 */
async function makeFriends(a, b) {
  const sent = await request("/api/friends/requests", {
    user: a,
    method: "POST",
    body: { username: b.username },
  });
  assert.equal(sent.status, 201, `friend request: ${show(sent.data)}`);
  const accepted = await request(`/api/friends/requests/${sent.data.requestId}/accept`, {
    user: b,
    method: "POST",
  });
  assert.equal(accepted.status, 200, `accept friend request: ${show(accepted.data)}`);
}

/**
 * Runs SQL inside the postgres container; the credentials come from the
 * container's own environment, never from this script.
 * @param sql - The statements to run.
 * @returns What psql printed, without spaces around it (values only, `-t -A`).
 */
function psql(sql) {
  const result = spawnSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "postgres",
      "sh",
      "-c",
      'psql -X -q -t -A -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
    ],
    { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`psql failed: ${result.stderr}`);
  return result.stdout.trim();
}

/**
 * Removes this run's users (their lists and ratings go with them) and the
 * fake movies. Runs before the test too, because a run stopped with Ctrl-C
 * skips the cleanup. Order matters: a movie cannot be deleted while a list
 * entry or a rating points to it (onDelete: Restrict).
 */
function cleanup() {
  const fakeTitles = `SELECT id FROM title WHERE "tmdbId" IN (${FAKE_IDS.join(", ")})`;
  psql(`
    DELETE FROM "user" WHERE email IN (${emails.map((email) => `'${email}'`).join(", ")});
    DELETE FROM tracking WHERE "titleId" IN (${fakeTitles});
    DELETE FROM title_rating WHERE "titleId" IN (${fakeTitles});
    DELETE FROM title WHERE id IN (${fakeTitles});
  `);
}

/**
 * Stores the fake movies as local copies, as if a user had added them before.
 * The overview movies go into B's `to_be_watched`, one minute apart, so the
 * newest comes first.
 * @param b - The owner of the 13 overview movies.
 */
function seedFakeMovies(b) {
  const values = FAKE_IDS.filter((id) => id !== NOT_STORED)
    .map((id) => `(${id}, 'Smoke ${id}')`)
    .join(", ");
  psql(`
    INSERT INTO title ("tmdbId", title) VALUES ${values};
    INSERT INTO tracking ("userId", "titleId", status, "updatedAt")
    SELECT u.id, t.id, 'to_be_watched', now() - (t."tmdbId" - 2100000301) * interval '1 minute'
    FROM "user" u, title t
    WHERE u.username = '${b.username}' AND t."tmdbId" IN (${OVERVIEW_IDS.join(", ")});
  `);
}

/**
 * The number of requests sent to TMDB so far: the sum of `tmdb_requests_total`
 * over every status, read from web's metrics inside the stack.
 * @returns The total; it grows only when the client really calls TMDB.
 */
function tmdbCalls() {
  const result = spawnSync(
    "docker",
    ["compose", "exec", "-T", "nginx", "curl", "-s", "http://web:3000/api/metrics"],
    { encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(`metrics failed: ${result.stderr}`);
  return result.stdout
    .split("\n")
    .filter((line) => line.startsWith("tmdb_requests_total{"))
    .reduce((sum, line) => sum + Number(line.split(" ").at(-1)), 0);
}

/**
 * Connects a user to Socket.IO and keeps every `activity:new` it receives.
 * @param user - The user whose session opens the socket.
 * @returns The socket and the list of received activities.
 */
async function listenToActivity(user) {
  const socket = createSocketClient(origin, {
    path: "/socket.io/",
    forceNew: true,
    reconnection: false,
    transports: ["websocket"],
    extraHeaders: { Cookie: user.cookie, Origin: origin },
  });
  sockets.push(socket);
  const activities = [];
  socket.on("activity:new", (activity) => activities.push(activity));

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out waiting for session:ready")), 10_000);
    socket.once("session:ready", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
  return { socket, activities };
}

/**
 * Waits for an activity that matches, among those not checked yet.
 * @param listener - What {@link listenToActivity} returned.
 * @param from - How many activities were already there before the action.
 * @param match - The fields the new activity must have.
 * @param label - What is expected, for the output.
 */
async function expectActivity(listener, from, match, label) {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const found = listener.activities.slice(from).find((activity) =>
      Object.entries(match).every(([key, value]) =>
        key === "tmdbId" ? activity.movie.tmdbId === value : activity[key] === value,
      ),
    );
    if (found) {
      pass(`${label} (${found.id})`);
      return;
    }
    await delay(100);
  }
  throw new Error(`${label}: no matching activity:new; received ${show(listener.activities.slice(from))}`);
}

/**
 * Checks that no new activity arrives for a while.
 * @param listener - What {@link listenToActivity} returned.
 * @param from - How many activities were there before the action.
 * @param label - What must stay silent, for the output.
 */
async function expectNoActivity(listener, from, label) {
  await delay(QUIET_MS);
  assert.equal(listener.activities.length, from, `${label}: got ${show(listener.activities.slice(from))}`);
  pass(`${label} (nothing in ${QUIET_MS} ms)`);
}

/**
 * Every Product Base route answers 401 without a session.
 */
async function checkNoSession() {
  section("No session");
  const routes = [
    ["GET", `/api/catalog/movies/${INCEPTION}`],
    ["GET", "/api/me/lists"],
    ["GET", "/api/me/lists/watched"],
    ["POST", "/api/me/lists/watched/movies", { tmdbId: M1 }],
    ["DELETE", `/api/me/lists/watched/movies/${M1}`],
    ["PUT", `/api/me/movies/${M1}/rating`, { value: 4 }],
    ["DELETE", `/api/me/movies/${M1}/rating`],
  ];
  for (const [method, path, body] of routes) {
    expectStatus(await request(path, { method, body }), 401, `${method} ${path}`);
  }
}

/**
 * The movie page, against the real TMDB: our field names, the user's data,
 * the 404 and the 400s.
 * @param a - The user who looks at the page.
 */
async function checkMoviePage(a) {
  section("Movie page");
  const page = await request(`/api/catalog/movies/${INCEPTION}`, { user: a });
  expectStatus(page, 200, `GET /api/catalog/movies/${INCEPTION}`);
  expectEqual(page.data.title, "Inception", "title");
  for (const field of ["originalTitle", "posterPath", "genres", "directors", "cast", "junoRating"]) {
    assert.ok(field in page.data, `missing field ${field}`);
  }
  pass("our field names (originalTitle, posterPath, genres, directors, cast, junoRating)");
  assert.ok(page.data.cast.length <= 10, "more than 10 actors");
  pass(`cast has at most 10 actors (${page.data.cast.length})`);
  expectEqual([page.data.myStatus, page.data.myRating], [null, null], "myStatus and myRating before any list");

  const missing = await request(`/api/catalog/movies/${MISSING_ON_TMDB}`, { user: a });
  expectStatus(missing, 404, `GET /api/catalog/movies/${MISSING_ON_TMDB}`);
  expectEqual(missing.data, { errors: { tmdbId: "Movie not found" } }, "404 body");

  for (const bad of ["abc", "0", "027205", "99999999999"]) {
    expectInvalid(await request(`/api/catalog/movies/${bad}`, { user: a }), ["tmdbId"], `tmdbId "${bad}"`);
  }

  await request(`/api/me/lists/watched/movies`, { user: a, method: "POST", body: { tmdbId: INCEPTION } });
  await request(`/api/me/movies/${INCEPTION}/rating`, { user: a, method: "PUT", body: { value: 5 } });
  const mine = await request(`/api/catalog/movies/${INCEPTION}`, { user: a });
  expectEqual([mine.data.myStatus, mine.data.myRating], ["watched", 5], "myStatus and myRating after watching and rating");
  assert.ok(mine.data.junoRating && mine.data.junoRating.count >= 1, "junoRating missing");
  pass(`junoRating counts the rating (${show(mine.data.junoRating)})`);
  const stored = psql(`
    SELECT count(*) FROM title t JOIN title_genre tg ON tg."titleId" = t.id WHERE t."tmdbId" = ${INCEPTION};
  `);
  assert.ok(Number(stored) > 0, "Inception was not stored with its genres");
  pass(`adding a movie stored its local copy with its genres (${stored} genres)`);
}

/**
 * The cache, through the TMDB metrics: a movie asked twice reaches TMDB at
 * most once; a missing movie is cached too, and still answers 404.
 * `checkMoviePage` already asked for both movies. When the cached Inception was
 * old (from an earlier run), Next.js answered with it and refreshed it in the
 * background: we wait for that late TMDB call, so it is not counted here.
 * @param a - The user who asks.
 */
async function checkCache(a) {
  section("Cache (TMDB metrics)");
  await delay(TMDB_REFRESH_MS);
  await request(`/api/catalog/movies/${INCEPTION}`, { user: a });
  const afterFirst = tmdbCalls();
  await request(`/api/catalog/movies/${INCEPTION}`, { user: a });
  expectEqual(tmdbCalls() - afterFirst, 0, "TMDB calls for the same movie asked again (from the cache)");

  await request(`/api/catalog/movies/${MISSING_ON_TMDB}`, { user: a });
  const afterMissing = tmdbCalls();
  const again = await request(`/api/catalog/movies/${MISSING_ON_TMDB}`, { user: a });
  expectStatus(again, 404, "missing movie asked again, after the cache");
  expectEqual(tmdbCalls() - afterMissing, 0, "TMDB calls for the missing movie asked again (a 404 is cached)");
}

/**
 * Adding, moving, re-watching and removing, with the fake stored movies,
 * which never reach TMDB.
 * @param a - The owner of the lists.
 */
async function checkLists(a) {
  section("Lists");
  const before = tmdbCalls();
  const added = await request("/api/me/lists/watching/movies", { user: a, method: "POST", body: { tmdbId: M1 } });
  expectStatus(added, 201, "add a new movie to watching");
  expectEqual([added.data.tmdbId, added.data.status, added.data.watchedAt], [M1, "watching", null], "the list item");
  expectEqual(tmdbCalls() - before, 0, "TMDB calls to add a stored movie (lists work with TMDB down)");

  const same = await request("/api/me/lists/watching/movies", { user: a, method: "POST", body: { tmdbId: M1 } });
  expectStatus(same, 200, "add it to the same list again (nothing changes)");

  const watched = await request("/api/me/lists/watched/movies", { user: a, method: "POST", body: { tmdbId: M1 } });
  expectStatus(watched, 200, "move it to watched");
  assert.ok(watched.data.watchedAt, "watchedAt not set");
  pass("watchedAt set when watched");

  await delay(20);
  const rewatch = await request("/api/me/lists/watched/movies", { user: a, method: "POST", body: { tmdbId: M1 } });
  expectStatus(rewatch, 200, "mark it watched again (a re-watch)");
  assert.ok(rewatch.data.watchedAt > watched.data.watchedAt, "watchedAt not updated on a re-watch");
  pass("watchedAt updated on a re-watch");

  const wrong = await request(`/api/me/lists/dropped/movies/${M1}`, { user: a, method: "DELETE" });
  expectStatus(wrong, 404, "remove it through the wrong list");
  expectEqual(wrong.data, { errors: { tmdbId: "Movie not in this list" } }, "404 body");
  const still = psql(`
    SELECT count(*) FROM tracking tr JOIN title t ON t.id = tr."titleId"
    JOIN "user" u ON u.id = tr."userId" WHERE u.username = '${a.username}' AND t."tmdbId" = ${M1};
  `);
  expectEqual(still, "1", "list entries left after the wrong removal");

  expectStatus(await request(`/api/me/lists/watched/movies/${M1}`, { user: a, method: "DELETE" }), 204, "remove it");

  const notStored = await request("/api/me/lists/watching/movies", { user: a, method: "POST", body: { tmdbId: NOT_STORED } });
  expectStatus(notStored, 404, "add a movie that is neither stored nor on TMDB");

  expectInvalid(
    await request("/api/me/lists/favorites/movies", { user: a, method: "POST", body: { tmdbId: "x" } }),
    ["status", "tmdbId"],
    "unknown list and a text tmdbId",
  );
  expectInvalid(
    await request("/api/me/lists/watched/movies", { user: a, method: "POST", body: [] }),
    ["tmdbId"],
    "a body that is not an object",
  );
  expectInvalid(
    await request(`/api/me/lists/favorites/movies/abc`, { user: a, method: "DELETE" }),
    ["status", "tmdbId"],
    "remove with an unknown list and a wrong tmdbId",
  );
}

/**
 * The overview: 12 movies per list at most, newest first, the four keys and
 * the real counts.
 * @param b - The owner of the 13 seeded movies.
 */
async function checkOverview(b) {
  section("Overview");
  const overview = await request("/api/me/lists", { user: b });
  expectStatus(overview, 200, "GET /api/me/lists");
  expectEqual(Object.keys(overview.data.lists).sort(), ["dropped", "to_be_watched", "watched", "watching"], "the four lists");
  expectEqual(overview.data.lists.to_be_watched.length, 12, "movies shown in to_be_watched (13 stored)");
  expectEqual(overview.data.counts, { to_be_watched: 13, watching: 0, watched: 0, dropped: 0 }, "counts");
  expectEqual(overview.data.lists.to_be_watched[0].tmdbId, OVERVIEW_IDS[0], "the newest comes first");
}

/**
 * One list, paginated: every movie on page 1 (13 fit in 20), newest first; a
 * page past the end is empty, not an error; a wrong status and page give 400.
 * @param b - The owner of the 13 seeded movies.
 */
async function checkListPage(b) {
  section("List page");
  const first = await request("/api/me/lists/to_be_watched", { user: b });
  expectStatus(first, 200, "GET /api/me/lists/to_be_watched");
  expectEqual(
    { page: first.data.page, totalPages: first.data.totalPages, totalResults: first.data.totalResults },
    { page: 1, totalPages: 1, totalResults: 13 },
    "page 1 by default",
  );
  expectEqual(first.data.results.map((movie) => movie.tmdbId), OVERVIEW_IDS, "the 13 movies, newest first");

  const pastEnd = await request("/api/me/lists/to_be_watched?page=2", { user: b });
  expectStatus(pastEnd, 200, "a page past the end");
  expectEqual(pastEnd.data.results, [], "its movies");

  expectInvalid(
    await request("/api/me/lists/favorites?page=0", { user: b }),
    ["status", "page"],
    "unknown list and page 0",
  );
}

/**
 * Rating only after watching, and the rating removed with the movie or when
 * it goes back to to_be_watched (rule B).
 * @param a - The user who rates.
 */
async function checkRatings(a) {
  section("Ratings");
  const rate = (tmdbId, value) =>
    request(`/api/me/movies/${tmdbId}/rating`, { user: a, method: "PUT", body: { value } });
  const add = (status, tmdbId) =>
    request(`/api/me/lists/${status}/movies`, { user: a, method: "POST", body: { tmdbId } });

  const notInList = await rate(M2, 4);
  expectStatus(notInList, 409, "rate a movie in none of my lists");
  expectEqual(notInList.data, { errors: { tmdbId: "Rate a movie after watching it" } }, "409 body");

  await add("to_be_watched", M2);
  expectStatus(await rate(M2, 4), 409, "rate a movie in to_be_watched");

  await add("dropped", M2);
  const rated = await rate(M2, 4);
  expectStatus(rated, 200, "rate a dropped movie");
  expectEqual(rated.data, { tmdbId: M2, value: 4 }, "MyRating");
  expectStatus(await rate(M2, 2), 200, "change the rating");

  for (const value of [0, 6, 4.5, "4"]) {
    expectInvalid(await rate(M2, value), ["value"], `value ${show(value)}`);
  }

  await add("to_be_watched", M2);
  expectStatus(
    await request(`/api/me/movies/${M2}/rating`, { user: a, method: "DELETE" }),
    404,
    "the rating is gone after moving back to to_be_watched",
  );

  await add("watched", M3);
  await rate(M3, 5);
  await request(`/api/me/lists/watched/movies/${M3}`, { user: a, method: "DELETE" });
  const left = psql(`
    SELECT count(*) FROM title_rating r JOIN title t ON t.id = r."titleId"
    JOIN "user" u ON u.id = r."userId" WHERE u.username = '${a.username}' AND t."tmdbId" = ${M3};
  `);
  expectEqual(left, "0", "ratings left after removing the movie");

  await add("watched", M3);
  await rate(M3, 3);
  expectStatus(await request(`/api/me/movies/${M3}/rating`, { user: a, method: "DELETE" }), 204, "remove a rating");
  expectStatus(await request(`/api/me/movies/${M3}/rating`, { user: a, method: "DELETE" }), 404, "remove it again");
}

/**
 * The live feed: B receives A's adds, moves, watched and ratings, and
 * nothing for a repeat or a removal.
 * @param a - The user who acts.
 * @param listener - B's socket, from {@link listenToActivity}.
 */
async function checkEvents(a, listener) {
  section("Live feed (activity:new)");
  const act = async (label, run, match) => {
    const from = listener.activities.length;
    await run();
    if (match) await expectActivity(listener, from, match, label);
    else await expectNoActivity(listener, from, label);
  };
  const add = (status, tmdbId) => () =>
    request(`/api/me/lists/${status}/movies`, { user: a, method: "POST", body: { tmdbId } });

  await act("add to watching → list event", add("watching", M1), { kind: "list", status: "watching", tmdbId: M1 });
  await act("same list again → no event", add("watching", M1));
  await act("move to watched → watched event", add("watched", M1), { kind: "watched", tmdbId: M1 });
  await act(
    "rate it → rating event",
    () => request(`/api/me/movies/${M1}/rating`, { user: a, method: "PUT", body: { value: 4 } }),
    { kind: "rating", rating: 4, tmdbId: M1 },
  );
  await act("remove it → no event", () => request(`/api/me/lists/watched/movies/${M1}`, { user: a, method: "DELETE" }));
}

/**
 * Requests at the same moment (#27, Tiago's review of #217). Postgres cancels
 * some of them even when they touch different rows (Serializable watches whole
 * index pages), and the server must try them again by itself: every answer is
 * a success, never a 5xx. Each case runs several rounds, because a race does
 * not happen every time.
 * @param a - The user of the two identical adds.
 * @param crowd - {@link CROWD} users with empty lists.
 */
async function checkConcurrency(a, crowd) {
  section("Requests at the same moment");
  const twice = await Promise.all([addMovie(a, "watching", M_CONCURRENT), addMovie(a, "watching", M_CONCURRENT)]);
  expectEqual(twice.map((result) => result.status).sort(), [200, 201], "statuses of two identical adds");
  const rows = psql(`
    SELECT count(*) FROM tracking tr JOIN title t ON t.id = tr."titleId"
    JOIN "user" u ON u.id = tr."userId" WHERE u.username = '${a.username}' AND t."tmdbId" = ${M_CONCURRENT};
  `);
  expectEqual(rows, "1", "list entries after two identical adds");

  for (const n of [3, CROWD]) {
    const users = crowd.slice(0, n);
    const sameMovie = await parallelRounds(crowd, () =>
      users.map((user) => addMovie(user, "watched", CROWD_IDS[0])),
    );
    expectEqual(sameMovie, { 201: n * ROUNDS }, `${n} users add the same movie at once, ${ROUNDS} rounds`);
    const manyMovies = await parallelRounds(crowd, () =>
      CROWD_IDS.slice(0, n).map((tmdbId) => addMovie(crowd[0], "watched", tmdbId)),
    );
    expectEqual(manyMovies, { 201: n * ROUNDS }, `1 user adds ${n} movies at once, ${ROUNDS} rounds`);
  }
  await checkSameRating(crowd);
  await checkRatingRace(crowd[0]);
}

/**
 * The same movie rated at the same moment (#27): {@link CROWD} times by one
 * user, as with two open tabs, then once by each user of the crowd. One
 * rating per user is left, with a value that the server accepted. One user's
 * requests change the SAME row, so a rare 503 (nothing saved) is accepted.
 * @param crowd - The users; the first one sends the repeated ratings.
 */
async function checkSameRating(crowd) {
  const movie = CROWD_IDS[0];
  const [user] = crowd;
  const unexpected = [];
  const wrongRounds = [];
  for (let round = 0; round < ROUNDS; round += 1) {
    clearLists(crowd);
    await addMovie(user, "watched", movie);
    const results = await Promise.all(Array.from({ length: CROWD }, (_, i) => rate(user, movie, (i % 5) + 1)));
    unexpected.push(...results.map((result) => result.status).filter((status) => ![200, 503].includes(status)));
    const accepted = results.filter((result) => result.status === 200).map((result) => result.data.value);
    const stored = storedRatings([user], movie);
    if (stored.length !== 1 || !accepted.includes(stored[0])) wrongRounds.push({ stored, accepted });
  }
  expectEqual(unexpected, [], `answers other than 200 and 503, 1 user rates a movie ${CROWD} times at once, ${ROUNDS} rounds`);
  expectEqual(wrongRounds, [], "rounds without exactly one rating, of a value that was accepted");

  clearLists(crowd);
  await Promise.all(crowd.map((member) => addMovie(member, "watched", movie)));
  const results = await Promise.all(crowd.map((member) => rate(member, movie, 5)));
  expectEqual(results.map((result) => result.status), crowd.map(() => 200), `${CROWD} users rate the same movie at once`);
  expectEqual(storedRatings(crowd, movie).length, CROWD, "ratings stored, one per user");
  clearLists(crowd);
}

/**
 * Rule B in a race: rating a watched movie, moving it to `to_be_watched`,
 * moving it back to `watched` and removing it, {@link CROWD} of each at once.
 * A rating may answer 409 (the movie was in `to_be_watched`, or in no list, at
 * that moment) and a removal 404 (it was in another list). Unlike the
 * cases above, all these requests change the SAME row, so the conflicts are
 * real and a request may lose every attempt: a rare 503 (nothing saved, try
 * again) is the right answer and is only reported. No answer is a 500, and no
 * rating is left on a movie that cannot be rated.
 * @param user - A user of the crowd.
 */
async function checkRatingRace(user) {
  const movie = CROWD_IDS[0];
  const statuses = [];
  let orphans = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    clearLists([user]);
    const added = await addMovie(user, "watched", movie);
    assert.equal(added.status, 201, `rating race setup: ${show(added.data)}`);
    const results = await Promise.all(
      Array.from({ length: CROWD }, () => [
        rate(user, movie, 4),
        addMovie(user, "to_be_watched", movie),
        addMovie(user, "watched", movie),
        request(`/api/me/lists/watched/movies/${movie}`, { user, method: "DELETE" }),
      ]).flat(),
    );
    statuses.push(...results.map((result) => result.status));
    orphans += Number(psql(`
      SELECT count(*) FROM title_rating r JOIN "user" u ON u.id = r."userId"
      WHERE u.username = '${user.username}' AND NOT EXISTS (
        SELECT 1 FROM tracking tr WHERE tr."userId" = r."userId" AND tr."titleId" = r."titleId"
        AND tr.status IN ('watched', 'watching', 'dropped'));
    `));
  }
  clearLists([user]);
  expectEqual(statuses.filter((status) => status === 500).length, 0, `500 answers in a rating race, ${ROUNDS} rounds`);
  expectEqual(orphans, 0, "ratings left on a movie that cannot be rated");
  info(`${statuses.filter((status) => status === 503).length} × 503 in ${statuses.length} requests (busy, nothing saved)`);
}

/**
 * Puts a movie in one of a user's lists.
 * @param user - The owner of the list.
 * @param status - The list.
 * @param tmdbId - The movie.
 * @returns What {@link request} returned.
 */
function addMovie(user, status, tmdbId) {
  return request(`/api/me/lists/${status}/movies`, { user, method: "POST", body: { tmdbId } });
}

/**
 * Rates a movie.
 * @param user - Who rates.
 * @param tmdbId - The movie.
 * @param value - Stars, from 1 to 5.
 * @returns What {@link request} returned.
 */
function rate(user, tmdbId, value) {
  return request(`/api/me/movies/${tmdbId}/rating`, { user, method: "PUT", body: { value } });
}

/**
 * Reads the ratings of a movie from the database.
 * @param users - Whose ratings, by username.
 * @param tmdbId - The movie.
 * @returns The stored values, one per row.
 */
function storedRatings(users, tmdbId) {
  const rows = psql(`
    SELECT r.value FROM title_rating r JOIN "user" u ON u.id = r."userId" JOIN title t ON t.id = r."titleId"
    WHERE t."tmdbId" = ${tmdbId} AND u.username IN (${users.map((user) => `'${user.username}'`).join(", ")});
  `);
  return rows.split("\n").filter(Boolean).map(Number);
}

/**
 * Sends a batch of requests at the same moment, {@link ROUNDS} times, with
 * empty lists before each round and after the last one.
 * @param users - Whose lists are emptied.
 * @param send - Starts the batch and returns its requests.
 * @returns How many answers had each HTTP status, e.g. `{ 201: 15 }`.
 */
async function parallelRounds(users, send) {
  const counts = {};
  for (let round = 0; round < ROUNDS; round += 1) {
    clearLists(users);
    for (const result of await Promise.all(send())) {
      counts[result.status] = (counts[result.status] ?? 0) + 1;
    }
  }
  clearLists(users);
  return counts;
}

/**
 * Empties the lists and ratings of some users.
 * @param users - The users, by username.
 */
function clearLists(users) {
  const ids = `SELECT id FROM "user" WHERE username IN (${users.map((user) => `'${user.username}'`).join(", ")})`;
  psql(`
    DELETE FROM title_rating WHERE "userId" IN (${ids});
    DELETE FROM tracking WHERE "userId" IN (${ids});
  `);
}

/**
 * Movies stored for the first time at the same moment: each user of the crowd
 * adds a different one. Storing a movie locks its genres, so movies with
 * genres in common could block each other (a deadlock, answered as a 500).
 * The movie pages are opened first, so TMDB's answers come from the cache and
 * the writes really happen together.
 * @param crowd - {@link CROWD} users with empty lists.
 */
async function checkNewMovies(crowd) {
  section("New movies at the same moment");
  for (const tmdbId of REAL_IDS) {
    const page = await request(`/api/catalog/movies/${tmdbId}`, { user: crowd[0] });
    assert.equal(page.status, 200, `open movie ${tmdbId}: ${show(page.data)}`);
  }
  const counts = {};
  for (let round = 0; round < ROUNDS; round += 1) {
    clearLists(crowd);
    removeUnusedMovies(REAL_IDS);
    const results = await Promise.all(crowd.map((user, index) => addMovie(user, "watched", REAL_IDS[index])));
    for (const { status } of results) counts[status] = (counts[status] ?? 0) + 1;
  }
  clearLists(crowd);
  removeUnusedMovies(REAL_IDS);
  expectEqual(counts, { 201: CROWD * ROUNDS }, `${CROWD} users add ${CROWD} different new movies at once, ${ROUNDS} rounds`);
}

/**
 * Deletes the local copy of some movies, so that the next add stores them
 * again. A movie in the list or the ratings of any user stays.
 * @param tmdbIds - The movies.
 */
function removeUnusedMovies(tmdbIds) {
  psql(`
    DELETE FROM title t WHERE t."tmdbId" IN (${tmdbIds.join(", ")})
    AND NOT EXISTS (SELECT 1 FROM tracking tr WHERE tr."titleId" = t.id)
    AND NOT EXISTS (SELECT 1 FROM title_rating r WHERE r."titleId" = t.id);
  `);
}

/** Prints the checks that cannot run here, and how to do them by hand. */
function printManualChecks() {
  section("By hand (not automated)");
  info("502 catalog unavailable: set a wrong TMDB_READ_ACCESS_TOKEN in .env, make dev,");
  info(`then open /api/catalog/movies/${INCEPTION} logged in → 502; the web logs show the path and status, never the token.`);
  info("Refresh: a 502 is not cached, so tmdb_requests_total grows at each refresh");
  info("(docker compose exec nginx curl -s http://web:3000/api/metrics | grep tmdb_requests_total).");
  info("503 too many requests: not caused on purpose (it would abuse TMDB); covered by the unit tests.");
}

/** Runs every check in order, with two fresh friends and a crowd of users. */
async function run() {
  section("Setup");
  cleanup();
  const a = await register(0);
  const b = await register(1);
  await makeFriends(a, b);
  seedFakeMovies(b);
  const listener = await listenToActivity(b);
  pass("two temporary friends, fake movies stored, B listening to Socket.IO");
  const crowd = [];
  for (let index = 2; index < usernames.length; index += 1) crowd.push(await register(index));
  pass(`${CROWD} more temporary users for the parallel checks`);

  await checkNoSession();
  await checkMoviePage(a);
  await checkCache(a);
  await checkLists(a);
  await checkOverview(b);
  await checkListPage(b);
  await checkRatings(a);
  await checkEvents(a, listener);
  await checkConcurrency(a, crowd);
  await checkNewMovies(crowd);
  printManualChecks();
}

let testError;
let cleanupError;
try {
  await run();
} catch (error) {
  testError = error;
} finally {
  for (const socket of sockets) socket.disconnect();
  try {
    cleanup();
  } catch (error) {
    cleanupError = error;
  }
}

console.log("");
if (testError) {
  console.error(`${styleText(["bold", "red"], "✗ FAILED:")} ${testError.message}`);
  if (testError instanceof assert.AssertionError) {
    console.error(`  ${styleText("green", "expected:")} ${show(testError.expected)}`);
    console.error(`  ${styleText("red", "actual:  ")} ${show(testError.actual)}`);
  }
}
if (cleanupError) {
  console.error(`${styleText(["bold", "red"], "✗ cleanup failed:")}`, cleanupError);
}
if (testError || cleanupError) {
  process.exitCode = 1;
} else {
  console.log(
    styleText(["bold", "green"], `✓ lists-api: all ${checks} checks passed`) +
      styleText("dim", " · temporary data removed"),
  );
}
