import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { inspect, styleText } from "node:util";

// Acceptance test for the Public API GET routes (#47):
//   GET /api/lists, GET /api/lists/{status} and GET /api/movies/{tmdbId}
// with two real users and real API keys.
// GET /api/movies/{tmdbId} asks TMDB. Without TMDB_READ_ACCESS_TOKEN in the web
// container (the usual case on our machines) the check is the 502 "Catalog
// unavailable"; with a token, it checks a real movie (200) instead. Contract: docs/api/public_api_routes.md.
// Run it through scripts/smoke/public-api.sh, against a running stack.
// Colors are only used in a terminal; NO_COLOR=1 turns them off.

const origin = process.env.JUNO_TEST_ORIGIN;
if (!origin) {
  throw new Error("JUNO_TEST_ORIGIN is required; run scripts/smoke/public-api.sh");
}

const nonce = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const prefix = `p${nonce}`;
const password = `PublicApiSmoke-${randomBytes(12).toString("hex")}`;
const usernames = ["a", "b"].map((suffix) => `${prefix}_${suffix}`);
const emails = usernames.map((username) => `${username}@example.com`);

// Fake movies and genre, with ids far from real TMDB ids (and from the ones of
// users-api.mjs), removed again by cleanup().
// 2100000201-203: the movies of A and B · 2100000301-322: a long list.
const tmdbIds = [2100000201, 2100000202, 2100000203];
const pageTmdbIds = Array.from({ length: 22 }, (_, i) => 2100000301 + i);
const genreTmdbId = 2100000299;

let checks = 0;

// --- Output -----------------------------------------------------------------

function section(title) {
  console.log(`\n${styleText(["bold", "cyan"], title)}`);
}

function pass(message) {
  checks += 1;
  console.log(`  ${styleText("green", "✓")} ${message}`);
}

function info(message) {
  console.log(`  ${styleText("dim", message)}`);
}

function show(value) {
  return inspect(value, { depth: null, breakLength: Infinity, colors: false });
}

function expectStatus(result, expected, label) {
  assert.equal(
    result.status,
    expected,
    `${label}: expected HTTP ${expected}, got ${result.status} ${show(result.data)}`,
  );
  pass(`${label} → ${styleText("bold", String(expected))}`);
}

function expectEqual(actual, expected, label) {
  assert.deepEqual(actual, expected, label);
  pass(`${label} = ${styleText("bold", show(expected))}`);
}

function expectNoStore(result, label) {
  assert.equal(result.headers.get("cache-control"), "no-store", `${label}: Cache-Control`);
  pass(`${label}: Cache-Control no-store`);
}

// --- HTTP and database helpers ------------------------------------------------

// `cookie`: a session (website routes). `key`: an API key (Public API routes).
async function request(path, { cookie, key, method = "GET", body } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (key) headers["x-api-key"] = key;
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

// The cookies a response sets, ready for a Cookie header ("" if none).
function sessionCookie(headers) {
  return headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .filter(Boolean)
    .join("; ");
}

async function register(index) {
  const username = usernames[index];
  const result = await request("/api/register", {
    method: "POST",
    body: { username, email: emails[index], password },
  });
  expectStatus(result, 201, `POST /api/register (${username})`);
  const cookie = sessionCookie(result.headers);
  assert.ok(cookie, `registration for ${username} did not return a session cookie`);
  return { username, cookie };
}

// Creates an API key on the website (#44), with the user's session.
async function createKey(user, name) {
  const result = await request("/api/me/api-keys", { cookie: user.cookie, method: "POST", body: { name } });
  expectStatus(result, 201, `POST /api/me/api-keys "${name}" (${user.username})`);
  return { id: result.data.id, key: result.data.key };
}

// Runs SQL inside the postgres container. The credentials come from the
// container's own environment, never from this script.
// Whether the web container has a TMDB token. Only "set" or "empty" leaves
// the container: never the token itself.
function webHasTmdbToken() {
  const result = spawnSync(
    "docker",
    ["compose", "exec", "-T", "web", "sh", "-c", '[ -n "$TMDB_READ_ACCESS_TOKEN" ] && echo set || echo empty'],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`docker compose exec web failed: ${result.stderr}`);
  return result.stdout.trim() === "set";
}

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
      'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
    ],
    { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`psql failed: ${result.stderr}`);
  }
}

// Runs before the test (a run stopped with Ctrl-C leaves the fake movies
// behind) and after it. Order matters: a title cannot be deleted while a
// tracking or rating points to it (onDelete: Restrict). Deleting the users
// cascades to their keys, trackings and ratings.
function cleanup() {
  const quotedEmails = emails.map((email) => `'${email}'`).join(", ");
  const fakeTitles = `SELECT id FROM title WHERE "tmdbId" IN (${[...tmdbIds, ...pageTmdbIds].join(", ")})`;
  psql(`
    DELETE FROM "user" WHERE email IN (${quotedEmails});
    DELETE FROM tracking WHERE "titleId" IN (${fakeTitles});
    DELETE FROM title_rating WHERE "titleId" IN (${fakeTitles});
    DELETE FROM title WHERE id IN (${fakeTitles});
    DELETE FROM genre WHERE "tmdbId" = ${genreTmdbId};
  `);
}

// A: m1 watching (rated 4), m2 to_be_watched.
// B: m1 watched (rated 2), m3 dropped.
// So the same movie is in a different list, with a different rating, for each user.
function seedListsAndRatings(a, b) {
  const [m1, m2, m3] = tmdbIds;
  psql(`
    INSERT INTO title ("tmdbId", title, "posterPath", "releaseDate", "runtimeMinutes") VALUES
      (${m1}, 'Smoke API 1', '/smoke1.jpg', '2010-07-15', 148),
      (${m2}, 'Smoke API 2', NULL, NULL, NULL),
      (${m3}, 'Smoke API 3', NULL, NULL, NULL);

    INSERT INTO genre ("tmdbId", name) VALUES (${genreTmdbId}, 'Smoke genre');
    INSERT INTO title_genre ("titleId", "genreId")
    SELECT t.id, g.id FROM title t, genre g
    WHERE t."tmdbId" = ${m1} AND g."tmdbId" = ${genreTmdbId};

    INSERT INTO tracking ("userId", "titleId", status, "updatedAt")
    SELECT u.id, t.id, s.status::list_status, now()
    FROM (VALUES
        ('${a}', ${m1}, 'watching'),
        ('${a}', ${m2}, 'to_be_watched'),
        ('${b}', ${m1}, 'watched'),
        ('${b}', ${m3}, 'dropped'))
      AS s(username, tmdb_id, status)
    JOIN "user" u ON u.username = s.username
    JOIN title t ON t."tmdbId" = s.tmdb_id;

    INSERT INTO title_rating ("userId", "titleId", value, "updatedAt")
    SELECT u.id, t.id, s.value, now()
    FROM (VALUES ('${a}', ${m1}, 4), ('${b}', ${m1}, 2)) AS s(username, tmdb_id, value)
    JOIN "user" u ON u.username = s.username
    JOIN title t ON t."tmdbId" = s.tmdb_id;
  `);
}

// Gives `owner` 22 more movies to watch, one minute apart, all older than m2.
function seedLongList(owner) {
  const first = pageTmdbIds[0];
  const last = pageTmdbIds.at(-1);
  psql(`
    INSERT INTO title ("tmdbId", title)
    SELECT n, 'Page ' || (n - ${first} + 1) FROM generate_series(${first}, ${last}) AS n;

    INSERT INTO tracking ("userId", "titleId", status, "updatedAt")
    SELECT u.id, t.id, 'to_be_watched', now() - interval '1 hour' - (t."tmdbId" - ${first}) * interval '1 minute'
    FROM "user" u JOIN title t ON t."tmdbId" BETWEEN ${first} AND ${last}
    WHERE u.username = '${owner}';
  `);
}

const titlesOf = (items) => items.map((item) => item.tmdbId);

// --- The tests --------------------------------------------------------------

async function runAcceptanceFlow() {
  const [m1, m2, m3] = tmdbIds;

  section("Setup: two new users, A and B, one API key each, their lists");
  cleanup();
  info("removed the fake movies of a stopped run, if any");
  const a = await register(0);
  const b = await register(1);
  const keyA = await createKey(a, "smoke A");
  const keyB = await createKey(b, "smoke B");
  seedListsAndRatings(a.username, b.username);
  info("A: m1 watching (4 stars), m2 to_be_watched · B: m1 watched (2 stars), m3 dropped");

  section("1. Without a valid key: 401, nothing read");
  for (const path of ["/api/lists", "/api/lists/watching", "/api/movies/27205"]) {
    let result = await request(path);
    expectStatus(result, 401, `GET ${path} without a key`);
    expectEqual(result.data, { errors: { _: "Send your API key in the x-api-key header" } }, "body (D-2)");
    expectNoStore(result, `GET ${path} 401`);

    result = await request(path, { cookie: a.cookie });
    expectStatus(result, 401, `GET ${path} with A's session cookie only`);

    result = await request(path, { key: `${keyA.key}x` });
    expectStatus(result, 401, `GET ${path} with a wrong key`);
    expectEqual(result.data, { errors: { _: "Invalid API key" } }, "body");
  }

  section("2. GET /api/lists: each key sees only its owner's lists");
  let result = await request("/api/lists", { key: keyA.key });
  expectStatus(result, 200, "GET /api/lists with A's key");
  expectNoStore(result, "GET /api/lists 200");
  expectEqual(Object.keys(result.data.lists).sort(), ["dropped", "to_be_watched", "watched", "watching"], "the four lists are present");
  expectEqual(titlesOf(result.data.lists.watching), [m1], "A watching");
  expectEqual(titlesOf(result.data.lists.to_be_watched), [m2], "A to_be_watched");
  expectEqual(titlesOf(result.data.lists.watched), [], "A watched (B's m1 is not here)");
  expectEqual(titlesOf(result.data.lists.dropped), [], "A dropped (B's m3 is not here)");
  const item = result.data.lists.watching[0];
  expectEqual(
    { ...item, updatedAt: typeof item.updatedAt },
    {
      tmdbId: m1,
      title: "Smoke API 1",
      posterPath: "/smoke1.jpg",
      backdropPath: null,
      releaseDate: "2010-07-15",
      genreIds: [genreTmdbId],
      runtimeMinutes: 148,
      status: "watching",
      watchedAt: null,
      updatedAt: "string",
      myRating: 4,
    },
    "A's m1 is a full ListItem with A's rating",
  );

  result = await request("/api/lists", { key: keyB.key });
  expectStatus(result, 200, "GET /api/lists with B's key");
  expectEqual(titlesOf(result.data.lists.watched), [m1], "B watched");
  expectEqual(result.data.lists.watched[0].myRating, 2, "B's m1 has B's rating, not A's");
  expectEqual(titlesOf(result.data.lists.dropped), [m3], "B dropped");
  expectEqual(titlesOf(result.data.lists.watching), [], "B watching (A's m1 is not here)");

  section("3. GET /api/lists/{status}");
  result = await request("/api/lists/watched", { key: keyA.key });
  expectStatus(result, 200, "GET /api/lists/watched with A's key");
  expectEqual(result.data, { page: 1, totalPages: 0, totalResults: 0, results: [] }, "A has nothing watched (B does)");

  result = await request("/api/lists/watched", { key: keyB.key });
  expectEqual(titlesOf(result.data.results), [m1], "GET /api/lists/watched with B's key");

  result = await request(`/api/lists/watching?userId=x&username=${b.username}`, { key: keyA.key });
  expectEqual(titlesOf(result.data.results), [m1], "a username in the query string is ignored: still A's list");

  seedLongList(a.username);
  info("A: 22 more movies to watch");
  result = await request("/api/lists/to_be_watched", { key: keyA.key });
  expectEqual(
    { page: result.data.page, totalPages: result.data.totalPages, totalResults: result.data.totalResults, count: result.data.results.length },
    { page: 1, totalPages: 2, totalResults: 23, count: 20 },
    "page 1 of A's to_be_watched",
  );
  expectEqual(result.data.results[0].tmdbId, m2, "last change first");
  result = await request("/api/lists/to_be_watched?page=2", { key: keyA.key });
  expectEqual(titlesOf(result.data.results), pageTmdbIds.slice(-3), "page 2 has the 3 oldest, oldest last");
  result = await request("/api/lists/to_be_watched?page=9", { key: keyA.key });
  expectEqual(result.data.results, [], "a page after the last one is empty");

  result = await request("/api/lists", { key: keyA.key });
  expectEqual(result.data.lists.to_be_watched.length, 23, "GET /api/lists is not paginated: all 23");

  for (const [path, field] of [
    ["/api/lists/favourites", "status"],
    ["/api/lists/WATCHED", "status"],
    ["/api/lists/watched?page=0", "page"],
    ["/api/lists/watched?page=abc", "page"],
    ["/api/lists/watched?page=99999999999999999999", "page"],
  ]) {
    result = await request(path, { key: keyA.key });
    expectStatus(result, 400, `GET ${path}`);
    assert.ok(field in result.data.errors, `${path}: error on ${field}, got ${show(result.data)}`);
    pass(`error on "${field}"`);
  }
  expectEqual(result.data, { errors: { page: "Must be a whole number from 1" } }, "a huge page: our message, not Zod's");

  section("4. GET /api/movies/{tmdbId}");
  for (const tmdbId of ["abc", "0", "-1", "1.5", "027205", "99999999999", "2147483648"]) {
    result = await request(`/api/movies/${tmdbId}`, { key: keyA.key });
    expectStatus(result, 400, `GET /api/movies/${tmdbId}`);
  }
  expectEqual(result.data, { errors: { tmdbId: "Invalid TMDB id" } }, "body: our message, before any TMDB call");
  expectNoStore(result, "GET /api/movies 400");

  if (webHasTmdbToken()) {
    info("the web container has a TMDB token: checking a real movie");
    result = await request("/api/movies/27205", { key: keyA.key });
    expectStatus(result, 200, "GET /api/movies/27205 with A's key");
    expectEqual(
      [result.data.tmdbId, typeof result.data.title, result.data.myStatus, result.data.myRating],
      [27205, "string", null, null],
      "a MovieDetails; A has no status or rating for it",
    );
    expectNoStore(result, "GET /api/movies 200");
  } else {
    info("no TMDB token in the web container: TMDB cannot answer, so the route must say so");
    for (const [label, key] of [["A's key", keyA.key], ["B's key", keyB.key], ["A's key again (a TMDB failure is not cached)", keyA.key]]) {
      result = await request(`/api/movies/${m1}`, { key });
      expectStatus(result, 502, `GET /api/movies/m1 with ${label}, TMDB unavailable`);
    }
    expectEqual(result.data, { errors: { _: "Catalog unavailable, try again" } }, "body: the website's TMDB error, no detail");
    expectNoStore(result, "GET /api/movies 502");
  }

  section("5. A revoked key stops working on the next request");
  const extra = await createKey(a, "smoke A, to revoke");
  result = await request("/api/lists", { key: extra.key });
  expectStatus(result, 200, "GET /api/lists with the new key");
  result = await request(`/api/me/api-keys/${extra.id}`, { cookie: a.cookie, method: "DELETE" });
  expectStatus(result, 204, "DELETE /api/me/api-keys/{id} (revoke)");
  result = await request("/api/lists", { key: extra.key });
  expectStatus(result, 401, "GET /api/lists with the revoked key");
  expectEqual(result.data, { errors: { _: "Invalid API key" } }, "same body as a wrong key");
  result = await request("/api/lists", { key: keyA.key });
  expectStatus(result, 200, "A's other key still works");
}

let failed = false;
try {
  await runAcceptanceFlow();
} catch (error) {
  failed = true;
  console.error(`\n${styleText("red", "✗")} ${error.message}`);
} finally {
  try {
    cleanup();
    info("\ncleanup: removed the test users and fake movies");
  } catch (error) {
    failed = true;
    console.error(`cleanup failed: ${error.message}`);
  }
}

if (failed) {
  process.exitCode = 1;
} else {
  console.log(`\n${styleText(["bold", "green"], `public-api: ${checks} checks passed`)}`);
}
