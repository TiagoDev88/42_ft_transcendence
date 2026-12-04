import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { inspect, styleText } from "node:util";

// Acceptance test for GET /api/users/{username} (#43).
// Run it through scripts/smoke/users-api.sh, against a running stack.
// Colors are only used in a terminal; NO_COLOR=1 turns them off.

const origin = process.env.JUNO_TEST_ORIGIN;
if (!origin) {
  throw new Error("JUNO_TEST_ORIGIN is required; run scripts/smoke/users-api.sh");
}

const nonce = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const prefix = `u${nonce}`;
const password = `UsersSmoke-${randomBytes(12).toString("hex")}`;
const usernames = ["a", "b"].map((suffix) => `${prefix}_${suffix}`);
const emails = usernames.map((username) => `${username}@example.com`);

// Fake movies, far from real TMDB ids, removed again by cleanup().
const tmdbIds = [2100000001, 2100000002, 2100000003];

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

// --- Checks: each one asserts, then prints what it proved --------------------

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

async function register(index) {
  const username = usernames[index];
  const result = await request("/api/register", {
    method: "POST",
    body: { username, email: emails[index], password },
  });
  expectStatus(result, 201, `POST /api/register (${username})`);

  const cookie = result.headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .filter(Boolean)
    .join("; ");
  assert.ok(cookie, `registration for ${username} did not return a session cookie`);
  return { username, cookie };
}

// Asks for a profile as `viewer` and checks it answered 200.
async function profile(viewer, username) {
  const result = await request(`/api/users/${encodeURIComponent(username)}`, { user: viewer });
  assert.equal(
    result.status,
    200,
    `GET /api/users/${username}: expected 200, got ${result.status} ${show(result.data)}`,
  );
  return result.data;
}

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

// Users first: deleting a user cascades to their trackings and ratings,
// and a title cannot be deleted while a tracking or rating points to it.
function cleanup() {
  const quotedEmails = emails.map((email) => `'${email}'`).join(", ");
  psql(`
    DELETE FROM "user" WHERE email IN (${quotedEmails});
    DELETE FROM title WHERE "tmdbId" IN (${tmdbIds.join(", ")});
  `);
}

// Gives the user 3 movies (2 watched, 1 dropped) rated 4, 4 and 3.
function seedListsAndRatings(username) {
  const [m1, m2, m3] = tmdbIds;
  psql(`
    INSERT INTO title ("tmdbId", title) VALUES
      (${m1}, 'Smoke 1'), (${m2}, 'Smoke 2'), (${m3}, 'Smoke 3');

    INSERT INTO tracking ("userId", "titleId", status, "updatedAt")
    SELECT u.id, t.id, s.status::list_status, now()
    FROM "user" u
    CROSS JOIN (VALUES (${m1}, 'watched'), (${m2}, 'watched'), (${m3}, 'dropped'))
      AS s(tmdb_id, status)
    JOIN title t ON t."tmdbId" = s.tmdb_id
    WHERE u.username = '${username}';

    INSERT INTO title_rating ("userId", "titleId", value, "updatedAt")
    SELECT u.id, t.id, s.value, now()
    FROM "user" u
    CROSS JOIN (VALUES (${m1}, 4), (${m2}, 4), (${m3}, 3)) AS s(tmdb_id, value)
    JOIN title t ON t."tmdbId" = s.tmdb_id
    WHERE u.username = '${username}';
  `);
}

// --- The tests --------------------------------------------------------------

async function runAcceptanceFlow() {
  section("Setup: two new users, A and B");
  const a = await register(0);
  const b = await register(1);

  section("1. No session");
  let result = await request(`/api/users/${a.username}`);
  expectStatus(result, 401, "GET /api/users/A without a cookie");
  expectEqual(result.data, { errors: { _: "You need to log in" } }, "body (error format D-2)");

  section("2. A opens their own profile");
  result = await request(`/api/users/${a.username}`, { user: a });
  expectStatus(result, 200, "GET /api/users/A as A");
  let data = result.data;
  expectEqual(data.username, a.username, "username");
  expectEqual(data.isMe, true, "isMe");
  expectEqual(data.friendship, null, "friendship (null on my own profile)");
  expectEqual(
    data.stats,
    {
      lists: { to_be_watched: 0, watching: 0, watched: 0, dropped: 0 },
      friends: 0,
      averageRating: null,
    },
    "stats of a new user",
  );
  expectEqual(result.headers.get("cache-control"), "no-store", "Cache-Control header");

  section("3. A opens B's profile (no relation yet)");
  data = await profile(a, b.username);
  expectEqual(data.isMe, false, "isMe");
  expectEqual(data.friendship, { status: "none", requestId: null }, "friendship");
  expectEqual("email" in data, false, "has an email field (private data)");

  section("4. Usernames that do not exist");
  for (const [name, why] of [
    ["nobody_here_43", "unknown user"],
    ["' OR 1=1--", "SQL injection attempt"],
    ["A", "uppercase (usernames are lowercase)"],
  ]) {
    result = await request(`/api/users/${encodeURIComponent(name)}`, { user: a });
    expectStatus(result, 404, `${why}: ${show(name)}`);
    assert.deepEqual(result.data, { errors: { username: "User not found" } });
  }
  pass(`every 404 body = ${styleText("bold", show({ errors: { username: "User not found" } }))}`);

  section("5. A sends B a friend request");
  result = await request("/api/friends/requests", {
    user: a,
    method: "POST",
    body: { username: b.username },
  });
  expectStatus(result, 201, "POST /api/friends/requests (A → B)");
  const { requestId } = result.data;
  info(`request id: ${requestId}`);
  expectEqual(
    (await profile(a, b.username)).friendship,
    { status: "request_sent", requestId },
    "A sees B: friendship",
  );
  expectEqual(
    (await profile(b, a.username)).friendship,
    { status: "request_received", requestId },
    "B sees A: friendship",
  );

  section("6. B accepts the request");
  result = await request(`/api/friends/requests/${requestId}/accept`, {
    user: b,
    method: "POST",
  });
  expectStatus(result, 200, `POST /api/friends/requests/${requestId}/accept (as B)`);
  for (const [viewer, owner, label] of [
    [a, b, "A sees B"],
    [b, a, "B sees A"],
  ]) {
    data = await profile(viewer, owner.username);
    expectEqual(data.friendship, { status: "friends", requestId: null }, `${label}: friendship`);
    expectEqual(data.stats.friends, 1, `${label}: stats.friends`);
  }

  section("7. Stats: A has 2 watched and 1 dropped movie, rated 4, 4 and 3");
  seedListsAndRatings(a.username);
  info("inserted straight into the database (the list routes do not exist yet)");
  data = await profile(b, a.username);
  expectEqual(
    data.stats.lists,
    { to_be_watched: 0, watching: 0, watched: 2, dropped: 1 },
    "stats.lists (empty lists are 0)",
  );
  expectEqual(data.stats.averageRating, 3.7, "stats.averageRating ((4+4+3)/3 = 3.666…)");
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
    styleText(["bold", "green"], `✓ users-api: all ${checks} checks passed`) +
      styleText("dim", " · temporary data removed"),
  );
}
