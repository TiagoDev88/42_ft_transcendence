import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { inspect, styleText } from "node:util";

// Acceptance test for GET /api/users/{username},
// GET /api/users/{username}/lists/{status} (#43), PATCH /api/me/profile (#41)
// and PUT /api/me/password (#173).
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

// Fake movies and genre, with ids far from real TMDB ids, removed again by cleanup().
// 2100000001-3: rated movies · 2100000101-122: a long list for pagination.
const tmdbIds = [2100000001, 2100000002, 2100000003];
const pageTmdbIds = Array.from({ length: 22 }, (_, i) => 2100000101 + i);
const genreTmdbId = 2100000099;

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

// `body` is sent as JSON. `rawBody` is sent as it is, with `contentType`, to
// test bodies that are not JSON.
async function request(path, { user, method = "GET", body, rawBody, contentType } = {}) {
  const headers = {};
  if (user) headers.cookie = user.cookie;
  const options = { method, headers };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    options.body = JSON.stringify(body);
  } else if (rawBody !== undefined) {
    headers["content-type"] = contentType;
    options.body = rawBody;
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

  const cookie = sessionCookie(result.headers);
  assert.ok(cookie, `registration for ${username} did not return a session cookie`);
  return { username, cookie };
}

// The cookies a response sets, ready for a Cookie header ("" if none).
function sessionCookie(headers) {
  return headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .filter(Boolean)
    .join("; ");
}

// Logs in again: a second session (a second "browser") of the same user.
async function login(index, userPassword) {
  const result = await request("/api/login", {
    method: "POST",
    body: { email: emails[index], password: userPassword },
  });
  return { status: result.status, cookie: sessionCookie(result.headers) };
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

// Runs before the test (a run stopped with Ctrl-C skips `finally` and leaves
// the fake movies behind) and after it. Order matters: a title cannot be
// deleted while a tracking or rating points to it (onDelete: Restrict).
// Deleting this run's users cascades to their trackings and ratings; the
// trackings and ratings of a stopped run's users are deleted by title.
// Deleting a title or the genre cascades to title_genre.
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

// Gives `owner` 3 movies, rated 4, 4 and 3:
//   m1 watched (1 h ago, with a genre, release date and runtime)
//   m2 watched (now, so it comes first)
//   m3 dropped
// `viewer` rates m1 with 5, to prove the list shows the owner's rating.
function seedListsAndRatings(owner, viewer) {
  const [m1, m2, m3] = tmdbIds;
  psql(`
    INSERT INTO title ("tmdbId", title, "releaseDate", "runtimeMinutes") VALUES
      (${m1}, 'Smoke 1', '2023-08-23', 151), (${m2}, 'Smoke 2', NULL, NULL),
      (${m3}, 'Smoke 3', NULL, NULL);

    INSERT INTO genre ("tmdbId", name) VALUES (${genreTmdbId}, 'Smoke genre');
    INSERT INTO title_genre ("titleId", "genreId")
    SELECT t.id, g.id FROM title t, genre g
    WHERE t."tmdbId" = ${m1} AND g."tmdbId" = ${genreTmdbId};

    INSERT INTO tracking ("userId", "titleId", status, "updatedAt")
    SELECT u.id, t.id, s.status::list_status, now() - s.age
    FROM "user" u
    CROSS JOIN (VALUES
        (${m1}, 'watched', interval '1 hour'),
        (${m2}, 'watched', interval '0'),
        (${m3}, 'dropped', interval '0'))
      AS s(tmdb_id, status, age)
    JOIN title t ON t."tmdbId" = s.tmdb_id
    WHERE u.username = '${owner}';

    INSERT INTO title_rating ("userId", "titleId", value, "updatedAt")
    SELECT u.id, t.id, s.value, now()
    FROM "user" u
    CROSS JOIN (VALUES (${m1}, 4), (${m2}, 4), (${m3}, 3)) AS s(tmdb_id, value)
    JOIN title t ON t."tmdbId" = s.tmdb_id
    WHERE u.username = '${owner}';

    INSERT INTO title_rating ("userId", "titleId", value, "updatedAt")
    SELECT u.id, t.id, 5, now() FROM "user" u, title t
    WHERE u.username = '${viewer}' AND t."tmdbId" = ${m1};
  `);
}

// Gives `owner` 22 movies to watch, one minute apart: the first id is the newest.
function seedLongList(owner) {
  const first = pageTmdbIds[0];
  const last = pageTmdbIds.at(-1);
  psql(`
    INSERT INTO title ("tmdbId", title)
    SELECT n, 'Page ' || (n - ${first} + 1) FROM generate_series(${first}, ${last}) AS n;

    INSERT INTO tracking ("userId", "titleId", status, "updatedAt")
    SELECT u.id, t.id, 'to_be_watched', now() - (t."tmdbId" - ${first}) * interval '1 minute'
    FROM "user" u JOIN title t ON t."tmdbId" BETWEEN ${first} AND ${last}
    WHERE u.username = '${owner}';
  `);
}

// Asks for one of `owner`'s lists as `viewer`.
function listRequest(viewer, owner, status, query = "") {
  return request(
    `/api/users/${encodeURIComponent(owner)}/lists/${encodeURIComponent(status)}${query}`,
    { user: viewer },
  );
}

// Changes `user`'s own profile.
function editProfile(user, body) {
  return request("/api/me/profile", { user, method: "PATCH", body });
}

// --- The tests --------------------------------------------------------------

async function runAcceptanceFlow() {
  section("Setup: two new users, A and B");
  cleanup();
  info("removed the fake movies of a stopped run, if any");
  const a = await register(0);
  const b = await register(1);

  section("1. No session");
  let result = await request(`/api/users/${a.username}`);
  expectStatus(result, 401, "GET /api/users/A without a cookie");
  expectEqual(result.data, { errors: { _: "You need to log in" } }, "body (error format D-2)");
  expectEqual(result.headers.get("cache-control"), "no-store", "Cache-Control header on the 401");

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
    assert.equal(result.headers.get("cache-control"), "no-store", `Cache-Control on 404 for ${name}`);
  }
  pass(`every 404 body = ${styleText("bold", show({ errors: { username: "User not found" } }))}`);
  pass(`every 404 has ${styleText("bold", "Cache-Control: no-store")} (a username created later must not look missing)`);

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
  seedListsAndRatings(a.username, b.username);
  info("inserted straight into the database (no route adds movies to lists yet)");
  data = await profile(b, a.username);
  expectEqual(
    data.stats.lists,
    { to_be_watched: 0, watching: 0, watched: 2, dropped: 1 },
    "stats.lists (empty lists are 0)",
  );
  expectEqual(data.stats.averageRating, 3.7, "stats.averageRating ((4+4+3)/3 = 3.666…)");

  const [m1, m2, m3] = tmdbIds;

  section("8. B opens A's watched list");
  result = await listRequest(b, a.username, "watched");
  expectStatus(result, 200, "GET /api/users/A/lists/watched as B");
  data = result.data;
  expectEqual(
    { page: data.page, totalPages: data.totalPages, totalResults: data.totalResults },
    { page: 1, totalPages: 1, totalResults: 2 },
    "page, totalPages, totalResults",
  );
  expectEqual(
    data.results.map((item) => item.tmdbId),
    [m2, m1],
    "order (last change first; the dropped movie is not here)",
  );
  const item = data.results.find((entry) => entry.tmdbId === m1);
  expectEqual(item.title, "Smoke 1", "title");
  expectEqual(item.status, "watched", "status");
  expectEqual(item.releaseDate, "2023-08-23", "releaseDate (YYYY-MM-DD, no time)");
  expectEqual(item.runtimeMinutes, 151, "runtimeMinutes");
  expectEqual(item.genreIds, [genreTmdbId], "genreIds (TMDB ids, not our internal ids)");
  expectEqual(item.myRating, 4, "myRating (A's rating 4, not B's 5)");
  expectEqual(
    [item.posterPath, item.backdropPath, item.watchedAt],
    [null, null, null],
    "empty values are null (posterPath, backdropPath, watchedAt)",
  );
  expectEqual(typeof item.updatedAt, "string", "updatedAt is an ISO string");
  expectEqual(
    Object.keys(item).sort(),
    [
      "backdropPath", "genreIds", "myRating", "posterPath", "releaseDate",
      "runtimeMinutes", "status", "title", "tmdbId", "updatedAt", "watchedAt",
    ],
    "fields (no internal id leaks)",
  );
  expectEqual(
    data.results.find((entry) => entry.tmdbId === m2).genreIds,
    [],
    "a movie with no genre has genreIds []",
  );
  expectEqual(result.headers.get("cache-control"), "no-store", "Cache-Control header");

  result = await listRequest(b, a.username, "dropped");
  expectEqual(
    result.data.results.map((entry) => [entry.tmdbId, entry.myRating]),
    [[m3, 3]],
    "A's dropped list: one movie, rated 3",
  );

  result = await listRequest(a, a.username, "watching");
  expectStatus(result, 200, "an empty list (A's watching, as A)");
  expectEqual(
    result.data,
    { page: 1, totalPages: 0, totalResults: 0, results: [] },
    "empty list body",
  );

  section("9. Pagination: A has 22 movies to watch, 20 per page");
  seedLongList(a.username);
  info("22 movies inserted, one minute apart");
  result = await listRequest(b, a.username, "to_be_watched");
  expectStatus(result, 200, "no ?page= (defaults to page 1)");
  expectEqual(
    [result.data.page, result.data.totalPages, result.data.totalResults, result.data.results.length],
    [1, 2, 22, 20],
    "[page, totalPages, totalResults, results on this page]",
  );
  expectEqual(result.data.results[0].tmdbId, pageTmdbIds[0], "page 1 starts with the newest movie");
  result = await listRequest(b, a.username, "to_be_watched", "?page=2");
  expectEqual(
    result.data.results.map((entry) => entry.tmdbId),
    pageTmdbIds.slice(20),
    "page 2 has the 2 oldest movies",
  );
  result = await listRequest(b, a.username, "to_be_watched", "?page=3");
  expectStatus(result, 200, "a page after the last one");
  expectEqual(result.data.results, [], "results of a page after the last one");

  section("10. Errors");
  result = await request(`/api/users/${a.username}/lists/watched`);
  expectStatus(result, 401, "no session");
  expectEqual(result.headers.get("cache-control"), "no-store", "Cache-Control header on the 401");
  for (const [owner, status, query, expected, why] of [
    [a.username, "batatas", "", 400, "unknown list"],
    [a.username, "Watched", "", 400, "list with a capital letter"],
    [a.username, "watched", "?page=0", 400, "page 0"],
    [a.username, "watched", "?page=abc", 400, "page that is not a number"],
    [a.username, "watched", "?page=1001", 400, "page above 1000"],
    ["nobody_here_43", "watched", "", 404, "unknown user"],
    ["nobody_here_43", "batatas", "", 400, "unknown user AND unknown list (validation runs first)"],
  ]) {
    result = await listRequest(b, owner, status, query);
    expectStatus(result, expected, why);
    assert.equal(result.headers.get("cache-control"), "no-store", `Cache-Control on ${why}`);
  }
  pass(`every 400 and 404 has ${styleText("bold", "Cache-Control: no-store")}`);
  result = await listRequest(b, a.username, "batatas", "?page=0");
  expectEqual(
    result.data,
    { errors: { status: "Unknown list", page: "Must be a whole number from 1" } },
    "two wrong fields → two errors in one body",
  );
  result = await listRequest(b, "nobody_here_43", "watched");
  expectEqual(result.data, { errors: { username: "User not found" } }, "404 body");

  section("11. Edit profile (PATCH /api/me/profile, #41)");
  result = await request("/api/me/profile", { method: "PATCH", body: {} });
  expectStatus(result, 401, "no session");
  expectEqual(result.headers.get("cache-control"), "no-store", "Cache-Control header on the 401");

  result = await editProfile(a, {});
  expectStatus(result, 200, "empty body changes nothing");
  expectEqual(result.data.username, a.username, "username unchanged");

  result = await editProfile(a, { name: "  Ana Smoke  ", bio: "Likes Villeneuve." });
  expectStatus(result, 200, "change name and bio");
  expectEqual(result.data.name, "Ana Smoke", "name (spaces trimmed)");
  expectEqual(result.data.bio, "Likes Villeneuve.", "bio");
  expectEqual(result.data.isMe, true, "answers with my own profile");

  result = await editProfile(a, { bio: "" });
  expectStatus(result, 200, "empty bio");
  expectEqual(result.data.bio, null, "empty bio is stored as null");

  result = await editProfile(a, { bio: "   " });
  expectStatus(result, 200, "bio of only spaces");
  expectEqual(result.data.bio, null, "bio of only spaces is stored as null");

  result = await editProfile(a, { name: "", bio: "a".repeat(161) });
  expectStatus(result, 400, "invalid name and bio");
  expectEqual(
    result.data,
    { errors: { name: "Between 1 and 50 characters", bio: "At most 160 characters" } },
    "two wrong fields → two errors in one body",
  );

  result = await editProfile(a, { username: b.username });
  expectStatus(result, 409, "username of someone else");
  expectEqual(result.data, { errors: { username: "Username already taken" } }, "409 body");

  result = await editProfile(a, { username: a.username });
  expectStatus(result, 200, "my own current username is not a conflict");

  const oldUsername = a.username;
  const newUsername = `${prefix}_n`;
  result = await editProfile(a, { username: newUsername });
  expectStatus(result, 200, "change username");
  expectEqual(result.data.username, newUsername, "new username");
  result = await request(`/api/users/${oldUsername}`, { user: b });
  expectStatus(result, 404, "old username no longer exists");
  result = await request(`/api/users/${newUsername}`, { user: b });
  expectStatus(result, 200, "profile is found under the new username");

  // #200: hidden characters (Gabriel's review of #190). Escapes, so they can be seen here.
  info("hidden and control characters (#200)");
  for (const [body, field, message, why] of [
    [{ name: "\u200B" }, "name", "Use at least one visible character", "name of only a zero width space"],
    [{ name: "a\u202Egnp.exe" }, "name", "Remove hidden or control characters", "name with a right-to-left override"],
    [{ name: "a\nb" }, "name", "Remove hidden or control characters", "name with a line break"],
    [{ name: "Ana\uD83D" }, "name", "Remove hidden or control characters", "name with half an emoji"],
    [{ bio: "a\u2066b" }, "bio", "Remove hidden or control characters", "bio with a bidi isolate"],
    [{ bio: "a\tb" }, "bio", "Remove hidden or control characters", "bio with a tab"],
  ]) {
    result = await editProfile(a, body);
    expectStatus(result, 400, why);
    assert.deepEqual(result.data, { errors: { [field]: message } }, why);
  }
  pass("each 400 has one message under the right field");
  const before = await profile(b, newUsername);
  expectEqual(before.name, "Ana Smoke", "after the 400s, the name did not change");

  const emojiName = "Ana \u{1F469}\u200D\u{1F4BB}";
  result = await editProfile(a, { name: emojiName });
  expectStatus(result, 200, "name with an emoji joined by ZWJ");
  expectEqual(result.data.name, emojiName, "name saved with the ZWJ");
  result = await editProfile(a, { name: "João D'Ávila", bio: "Line 1\nLine 2" });
  expectStatus(result, 200, "name with accents, bio with a line break");
  expectEqual([result.data.name, result.data.bio], ["João D'Ávila", "Line 1\nLine 2"], "[name, bio]");
  result = await editProfile(a, { bio: "\u200B\n" });
  expectStatus(result, 200, "bio with nothing visible");
  expectEqual(result.data.bio, null, "bio with nothing visible is stored as null");

  result = await editProfile(a, { email: "stolen@example.com", image: "https://evil.example/x.png", id: "x" });
  expectStatus(result, 200, "fields outside the schema");
  expectEqual(
    [result.data.id, result.data.image],
    [before.id, null],
    "[id, image] unchanged (only name, username and bio are written)",
  );

  section("12. Change password (PUT /api/me/password, #173)");
  const b2 = await login(1, password);
  expectStatus(b2, 200, "B logs in again: a second browser");
  const changePassword = (user, body) => request("/api/me/password", { user, method: "PUT", body });
  const newPassword = `${password}-new`;

  result = await changePassword(undefined, { currentPassword: password, newPassword });
  expectStatus(result, 401, "no session");
  expectEqual(result.data, { errors: { _: "You need to log in" } }, "401 body");
  result = await request("/api/me/password", {
    user: b, method: "PUT", rawBody: "currentPassword=x", contentType: "text/plain",
  });
  expectStatus(result, 415, "body that is not JSON (text/plain)");
  expectEqual(result.data, { errors: { _: "Unsupported media type" } }, "415 body");
  result = await request("/api/me/password", {
    user: b, method: "PUT", rawBody: "{not json", contentType: "application/json",
  });
  expectStatus(result, 400, "broken JSON");
  expectEqual(result.data, { errors: { _: "Invalid JSON" } }, "400 body");
  result = await changePassword(b, { currentPassword: password, newPassword: "short" });
  expectStatus(result, 400, "new password of 5 characters");
  expectEqual(result.data, { errors: { newPassword: "At least 8 characters" } }, "400 body");
  result = await changePassword(b, { currentPassword: "not-my-password", newPassword });
  expectStatus(result, 400, "wrong current password (400, not 401: no logout)");
  expectEqual(result.data, { errors: { currentPassword: "Current password is incorrect" } }, "400 body");
  result = await request(`/api/users/${b.username}`, { user: { cookie: b2.cookie } });
  expectStatus(result, 200, "after the failed tries, the second browser is still logged in");

  result = await changePassword(b, { currentPassword: password, newPassword, confirmPassword: "ignored" });
  expectStatus(result, 204, "correct change");
  expectEqual(result.data, null, "204 has no body");
  expectEqual(result.headers.get("cache-control"), "no-store", "Cache-Control header");
  const renewed = sessionCookie(result.headers);
  assert.ok(renewed, "the 204 did not set the new session cookie");
  pass("the 204 sets a new session cookie for this browser");

  result = await request(`/api/users/${b.username}`, { user: { cookie: renewed } });
  expectStatus(result, 200, "this browser, with the new cookie, is still logged in");
  result = await request(`/api/users/${b.username}`, { user: { cookie: b2.cookie } });
  expectStatus(result, 401, "the second browser is logged out");
  result = await request(`/api/users/${b.username}`, { user: b });
  expectStatus(result, 401, "the old cookie of this browser no longer works");

  expectStatus(await login(1, password), 401, "login with the old password");
  expectStatus(await login(1, newPassword), 200, "login with the new password");

  result = await request("/api/auth/change-password", {
    user: { cookie: renewed }, method: "POST", body: { currentPassword: newPassword, newPassword: password },
  });
  expectStatus(result, 404, "Better Auth's own /api/auth/change-password is disabled");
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
