import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { inspect, styleText } from "node:util";

// Acceptance test for GET /api/me/stats and the /stats page (#62), the demo
// script of the issue: two users with real watch history in the database,
// stats that change when a movie is marked as watched, the date ranges, and
// no way to read the other user's stats.
// Run it through scripts/smoke/stats-api.sh, against a running stack.
// Colors are only used in a terminal; NO_COLOR=1 turns them off.

const origin = process.env.JUNO_TEST_ORIGIN;
if (!origin) {
  throw new Error("JUNO_TEST_ORIGIN is required; run scripts/smoke/stats-api.sh");
}

const nonce = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const prefix = `s${nonce}`;
const password = `StatsSmoke-${randomBytes(12).toString("hex")}`;
const usernames = ["a", "b"].map((suffix) => `${prefix}_${suffix}`);
const emails = usernames.map((username) => `${username}@example.com`);

// Fake movies and genre, with ids far from real TMDB ids (below the int32
// limit of the column; users-api.mjs uses 21000001xx), removed by cleanup().
const tmdbIds = [2140000001, 2140000002, 2140000003, 2140000004];
const genreTmdbId = 2140000099;
const genreName = `Smoke genre ${nonce}`;

let checks = 0;

// --- Output -----------------------------------------------------------------

function section(title) {
  console.log(`\n${styleText(["bold", "cyan"], title)}`);
}

function pass(message) {
  checks += 1;
  console.log(`  ${styleText("green", "✓")} ${message}`);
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

// --- HTTP and database helpers ------------------------------------------------

async function request(path, { user, method = "GET", body, redirect = "follow" } = {}) {
  const headers = {};
  if (user) headers.cookie = user.cookie;
  const options = { method, headers, redirect };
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

async function stats(user, query = "") {
  const result = await request(`/api/me/stats${query}`, { user });
  assert.equal(
    result.status,
    200,
    `GET /api/me/stats${query}: expected 200, got ${result.status} ${show(result.data)}`,
  );
  return result.data;
}

const total = (buckets) => buckets.reduce((sum, bucket) => sum + bucket.count, 0);

// Runs SQL inside the postgres container. The credentials come from the
// container's own environment, never from this script.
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

// Before the test (a run stopped with Ctrl-C leaves data behind) and after
// it. Same order as users-api.mjs: titles are Restrict, users cascade.
function cleanup() {
  const quotedEmails = emails.map((email) => `'${email}'`).join(", ");
  const fakeTitles = `SELECT id FROM title WHERE "tmdbId" IN (${tmdbIds.join(", ")})`;
  psql(`
    DELETE FROM "user" WHERE email IN (${quotedEmails});
    DELETE FROM tracking WHERE "titleId" IN (${fakeTitles});
    DELETE FROM title_rating WHERE "titleId" IN (${fakeTitles});
    DELETE FROM title WHERE id IN (${fakeTitles});
    DELETE FROM genre WHERE "tmdbId" = ${genreTmdbId};
  `);
}

// Watch history, in UTC (the columns hold UTC):
//   A: m1 watched today 00:01 (120 min, genre)   m2 watched yesterday 12:00 (no runtime, genre)
//      m3 watched 40 days ago (90 min)           m4 dropped
//      ratings m1 = 5, m2 = 4
//   B: m1, m2, m3 watched today, all rated 1: B's data must never show in A's stats.
// 40 days ago is always outside "4w" (at most 27 days) and inside "3m" (at least 84).
function seedHistory(a, b) {
  const [m1, m2, m3, m4] = tmdbIds;
  const today = `date_trunc('day', now() AT TIME ZONE 'UTC')`;
  psql(`
    INSERT INTO title ("tmdbId", title, "runtimeMinutes") VALUES
      (${m1}, 'Stats 1', 120), (${m2}, 'Stats 2', NULL), (${m3}, 'Stats 3', 90), (${m4}, 'Stats 4', 100);
    INSERT INTO genre ("tmdbId", name) VALUES (${genreTmdbId}, '${genreName}');
    INSERT INTO title_genre ("titleId", "genreId")
    SELECT t.id, g.id FROM title t, genre g
    WHERE t."tmdbId" IN (${m1}, ${m2}) AND g."tmdbId" = ${genreTmdbId};

    INSERT INTO tracking ("userId", "titleId", status, "watchedAt", "updatedAt")
    SELECT u.id, t.id, s.status::list_status, s.watched, now()
    FROM "user" u
    CROSS JOIN (VALUES
        (${m1}, 'watched', ${today} + interval '1 minute'),
        (${m2}, 'watched', ${today} - interval '12 hours'),
        (${m3}, 'watched', ${today} - interval '40 days' + interval '12 hours'),
        (${m4}, 'dropped', NULL::timestamp))
      AS s(tmdb_id, status, watched)
    JOIN title t ON t."tmdbId" = s.tmdb_id
    WHERE u.username = '${a}';

    INSERT INTO title_rating ("userId", "titleId", value, "updatedAt")
    SELECT u.id, t.id, s.value, now()
    FROM "user" u
    CROSS JOIN (VALUES (${m1}, 5), (${m2}, 4)) AS s(tmdb_id, value)
    JOIN title t ON t."tmdbId" = s.tmdb_id
    WHERE u.username = '${a}';

    INSERT INTO tracking ("userId", "titleId", status, "watchedAt", "updatedAt")
    SELECT u.id, t.id, 'watched', ${today} + interval '1 minute', now()
    FROM "user" u, title t WHERE u.username = '${b}' AND t."tmdbId" IN (${m1}, ${m2}, ${m3});
    INSERT INTO title_rating ("userId", "titleId", value, "updatedAt")
    SELECT u.id, t.id, 1, now()
    FROM "user" u, title t WHERE u.username = '${b}' AND t."tmdbId" IN (${m1}, ${m2}, ${m3});
  `);
}

// --- The flow -------------------------------------------------------------------

async function runAcceptanceFlow() {
  cleanup();

  section("Access");
  expectStatus(await request("/api/me/stats"), 401, "GET /api/me/stats without a session");
  const page = await request("/stats", { redirect: "manual" });
  assert.ok([302, 303, 307].includes(page.status), `/stats without a session: got ${page.status}`);
  assert.match(page.headers.get("location") ?? "", /\/login\?next=%2Fstats$/);
  pass("/stats without a session redirects to /login?next=%2Fstats");

  const a = await register(0);
  const b = await register(1);

  section("A new user");
  const empty = await stats(a, "?tz=UTC");
  expectEqual(
    { range: empty.range, movies: empty.moviesWatched, minutes: empty.minutesWatched, streak: empty.streak },
    { range: "3m", movies: 0, minutes: 0, streak: { current: 0, longest: 0 } },
    "default range 3m, nothing watched",
  );
  expectEqual(empty.perPeriod.buckets.length, 13, "3m has 13 weeks, empty ones included");
  expectEqual(
    empty.ratings.map((row) => row.count),
    [0, 0, 0, 0, 0],
    "ratings 1 to 5, all 0",
  );

  section("Real history (A), in UTC");
  seedHistory(a.username, b.username);
  const fourWeeks = await stats(a, "?range=4w&tz=UTC");
  expectEqual(
    {
      movies: fourWeeks.moviesWatched,
      minutes: fourWeeks.minutesWatched,
      withoutRuntime: fourWeeks.moviesWithoutRuntime,
      weeks: fourWeeks.perPeriod.buckets.length,
      inWeeks: total(fourWeeks.perPeriod.buckets),
    },
    { movies: 2, minutes: 120, withoutRuntime: 1, weeks: 4, inWeeks: 2 },
    "4w: 2 movies (the dropped one and the 40-day-old one are out), 120 min, 1 without runtime",
  );
  expectEqual(fourWeeks.genres, [{ name: genreName, count: 2 }], "4w: genres counted in the database");
  expectEqual(
    { ratings: fourWeeks.ratings.map((row) => row.count), average: fourWeeks.averageRating },
    { ratings: [0, 0, 0, 1, 1], average: 4.5 },
    "4w: rating distribution and average (B's 1-star ratings are not here)",
  );
  expectEqual(fourWeeks.streak, { current: 2, longest: 2 }, "streak: yesterday and today");

  const threeMonths = await stats(a, "?range=3m&tz=UTC");
  expectEqual(
    {
      movies: threeMonths.moviesWatched,
      minutes: threeMonths.minutesWatched,
      inWeeks: total(threeMonths.perPeriod.buckets),
    },
    { movies: 3, minutes: 210, inWeeks: 3 },
    "3m: the 40-day-old movie is in",
  );
  const allTime = await stats(a, "?range=all&tz=UTC");
  expectEqual(
    { unit: allTime.perPeriod.unit, from: allTime.from, inMonths: total(allTime.perPeriod.buckets) },
    { unit: "month", from: null, inMonths: 3 },
    "all: counted per month, no start date",
  );

  section("Mark a movie as watched: the stats change");
  const marked = await request("/api/me/lists/watched/movies", {
    user: a,
    method: "POST",
    body: { tmdbId: tmdbIds[3] },
  });
  assert.ok(
    [200, 201].includes(marked.status),
    `POST /api/me/lists/watched/movies: got ${marked.status} ${show(marked.data)}`,
  );
  pass("POST /api/me/lists/watched/movies (dropped → watched, no TMDB call: the movie is stored)");
  const after = await stats(a, "?range=4w&tz=UTC");
  expectEqual(
    { movies: after.moviesWatched, minutes: after.minutesWatched },
    { movies: 3, minutes: 220 },
    "4w after marking: one movie and 100 min more",
  );

  section("Only my own stats");
  const other = await stats(b, "?range=4w&tz=UTC");
  expectEqual(
    { movies: other.moviesWatched, ratings: other.ratings.map((row) => row.count) },
    { movies: 3, ratings: [3, 0, 0, 0, 0] },
    "B sees B's history",
  );
  const bId = spawnSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "postgres",
      "sh",
      "-c",
      `psql -X -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT id FROM \\"user\\" WHERE username = '${b.username}'"`,
    ],
    { encoding: "utf8" },
  ).stdout.trim();
  assert.ok(bId, "could not read B's id");
  expectStatus(
    await request(`/api/me/stats?userId=${bId}`, { user: a }),
    400,
    "A asks with ?userId=<B>: refused, not B's stats",
  );
  expectStatus(await request(`/api/users/${b.username}/stats`, { user: a }), 404, "no per-user stats route");

  section("Parameters");
  expectStatus(await request("/api/me/stats?range=1y", { user: a }), 400, "unknown range");
  expectEqual((await stats(a, "?tz=Not/AZone")).timeZone, "UTC", "unknown time zone falls back to UTC");
  expectEqual((await stats(a, "?tz=Asia/Tokyo")).timeZone, "Asia/Tokyo", "a valid time zone is used");

  section("Page");
  const html = await request("/stats?range=4w", { user: a });
  expectStatus(html, 200, "GET /stats?range=4w with a session");
  assert.match(String(html.data), /Movies watched/);
  assert.match(String(html.data), /Movies per week/);
  pass("/stats shows the summary and the chart");
}

// --- Runner: always clean up, even when a check fails --------------------------

let testError;
let cleanupError;
try {
  await runAcceptanceFlow();
} catch (error) {
  testError = error;
} finally {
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
  } else {
    console.error(testError);
  }
}
if (cleanupError) {
  console.error(`${styleText(["bold", "red"], "✗ cleanup failed:")}`, cleanupError);
}
if (testError || cleanupError) {
  process.exitCode = 1;
} else {
  console.log(
    styleText(["bold", "green"], `✓ stats-api: all ${checks} checks passed`) +
      styleText("dim", " · temporary data removed"),
  );
}
