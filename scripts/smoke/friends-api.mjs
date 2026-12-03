import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const origin = process.env.JUNO_TEST_ORIGIN;
if (!origin) {
  throw new Error("JUNO_TEST_ORIGIN is required; run scripts/smoke/friends-api.sh");
}

const nonce = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const prefix = `f${nonce}`;
const password = `FriendsSmoke-${randomBytes(12).toString("hex")}`;
const usernames = ["a", "b", "c"].map((suffix) => `${prefix}_${suffix}`);
const emails = usernames.map((username) => `${username}@example.com`);

function pass(message) {
  console.log(`  ok    ${message}`);
}

function expectStatus(result, expected, label) {
  assert.equal(result.status, expected, `${label}: ${JSON.stringify(result.data)}`);
}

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
  expectStatus(result, 201, `register ${username}`);

  const cookies = result.headers.getSetCookie();
  const cookie = cookies
    .map((value) => value.split(";", 1)[0])
    .filter(Boolean)
    .join("; ");
  assert.ok(cookie, `registration for ${username} did not return a session cookie`);
  return { username, cookie };
}

async function listFriends(user) {
  const result = await request("/api/me/friends", { user });
  expectStatus(result, 200, "list friends");
  return result.data;
}

async function relationship(user, username) {
  const result = await request(
    `/api/friends/relationship/${encodeURIComponent(username)}`,
    { user },
  );
  expectStatus(result, 200, "get relationship");
  return result.data;
}

function cleanupUsers() {
  const quotedEmails = emails.map((email) => `'${email}'`).join(", ");
  const sql = `DELETE FROM "user" WHERE email IN (${quotedEmails});\n`;
  const cleanup = spawnSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "postgres",
      "sh",
      "-c",
      'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
    ],
    { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  );
  if (cleanup.error) throw cleanup.error;
  if (cleanup.status !== 0) {
    throw new Error(`could not clean up temporary test users: ${cleanup.stderr}`);
  }
}

async function runAcceptanceFlow() {
  const users = [];
  for (let index = 0; index < usernames.length; index += 1) {
    users.push(await register(index));
  }
  const [a, b, c] = users;
  pass("registered three isolated test users");

  let result = await request("/api/friends/requests", {
    user: a,
    method: "POST",
    body: { username: b.username },
  });
  expectStatus(result, 201, "send request");
  assert.equal(result.data.status, "request_sent");
  let aList = await listFriends(a);
  let bList = await listFriends(b);
  assert.equal(aList.sentRequests.length, 1);
  assert.equal(bList.receivedRequests.length, 1);
  assert.deepEqual(await relationship(a, b.username), {
    status: "request_sent",
    requestId: result.data.requestId,
  });
  assert.deepEqual(await relationship(b, a.username), {
    status: "request_received",
    requestId: result.data.requestId,
  });
  pass("request appears in sender and recipient lists");

  result = await request(`/api/friends/requests/${result.data.requestId}/decline`, {
    user: b,
    method: "POST",
  });
  expectStatus(result, 204, "decline request");
  assert.equal((await listFriends(a)).sentRequests.length, 0);
  pass("declining removes the pending request");

  result = await request("/api/friends/requests", {
    user: a,
    method: "POST",
    body: { username: b.username },
  });
  expectStatus(result, 201, "send request to cancel");
  const requestIdToCancel = result.data.requestId;
  result = await request(`/api/friends/requests/${requestIdToCancel}`, {
    user: a,
    method: "DELETE",
  });
  expectStatus(result, 204, "cancel request");
  assert.equal((await listFriends(b)).receivedRequests.length, 0);
  pass("sender can cancel a pending request");

  const simultaneousRequests = await Promise.all([
    request("/api/friends/requests", {
      user: a,
      method: "POST",
      body: { username: b.username },
    }),
    request("/api/friends/requests", {
      user: b,
      method: "POST",
      body: { username: a.username },
    }),
  ]);
  assert.deepEqual(
    simultaneousRequests.map(({ status }) => status).sort(),
    [200, 201],
    "simultaneous reverse requests should create then accept one request",
  );
  aList = await listFriends(a);
  bList = await listFriends(b);
  assert.equal(aList.friends.length, 1);
  assert.equal(bList.friends.length, 1);
  assert.equal(aList.sentRequests.length + aList.receivedRequests.length, 0);
  assert.equal(bList.sentRequests.length + bList.receivedRequests.length, 0);
  assert.deepEqual(await relationship(a, b.username), {
    status: "friends",
    requestId: null,
  });
  pass("simultaneous reverse requests result in exactly one friendship");

  result = await request(`/api/me/friends/${aList.friends[0].id}`, {
    user: a,
    method: "DELETE",
  });
  expectStatus(result, 204, "remove friendship created by simultaneous requests");
  assert.equal((await listFriends(a)).friends.length, 0);
  assert.equal((await listFriends(b)).friends.length, 0);
  assert.deepEqual(await relationship(a, b.username), {
    status: "none",
    requestId: null,
  });
  pass("either user can remove the friendship created by simultaneous requests");

  result = await request("/api/friends/requests", {
    user: a,
    method: "POST",
    body: { username: a.username },
  });
  expectStatus(result, 400, "reject self-request");
  pass("self-request is rejected with 400");

  result = await request("/api/friends/requests", {
    user: c,
    method: "POST",
    body: { username: b.username },
  });
  expectStatus(result, 201, "create request addressed to B");
  const foreignRequestId = result.data.requestId;
  result = await request(`/api/friends/requests/${foreignRequestId}/accept`, {
    user: a,
    method: "POST",
  });
  expectStatus(result, 403, "reject accepting another user's request");
  result = await request(`/api/friends/requests/${foreignRequestId}`, {
    user: c,
    method: "DELETE",
  });
  expectStatus(result, 204, "clean up C's pending request");
  pass("another user cannot accept a request addressed to B (403)");

  result = await request("/api/friends/requests", {
    user: b,
    method: "POST",
    body: { username: a.username },
  });
  expectStatus(result, 201, "create request for explicit accept");
  result = await request(`/api/friends/requests/${result.data.requestId}/accept`, {
    user: a,
    method: "POST",
  });
  expectStatus(result, 200, "accept request");
  assert.equal((await listFriends(a)).friends.length, 1);
  assert.equal((await listFriends(b)).friends.length, 1);
  pass("recipient can accept a request");

  aList = await listFriends(a);
  result = await request(`/api/me/friends/${aList.friends[0].id}`, {
    user: a,
    method: "DELETE",
  });
  expectStatus(result, 204, "remove friend");
  assert.equal((await listFriends(a)).friends.length, 0);
  assert.equal((await listFriends(b)).friends.length, 0);
  pass("removing a friend clears both friend lists");
}

let testError;
let cleanupError;
try {
  await runAcceptanceFlow();
} catch (error) {
  testError = error;
} finally {
  try {
    cleanupUsers();
  } catch (error) {
    cleanupError = error;
  }
}

if (testError) {
  console.error("friends-api: acceptance test failed:", testError);
}
if (cleanupError) {
  console.error("friends-api: test-user cleanup failed:", cleanupError);
}
if (testError || cleanupError) {
  process.exitCode = 1;
} else {
  console.log("friends-api: all acceptance checks passed; temporary users removed");
}
