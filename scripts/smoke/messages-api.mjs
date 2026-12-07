import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const requireFromRealtime = createRequire(
  new URL("../../apps/realtime/package.json", import.meta.url),
);
const { io: createSocketClient } = requireFromRealtime("socket.io-client");

const origin = process.env.JUNO_TEST_ORIGIN;
if (!origin) {
  throw new Error("JUNO_TEST_ORIGIN is required; run scripts/smoke/messages-api.sh");
}

const nonce = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const prefix = `m${nonce}`;
const password = `MessagesSmoke-${randomBytes(12).toString("hex")}`;
const usernames = ["a", "b", "c"].map((suffix) => `${prefix}_${suffix}`);
const emails = usernames.map((username) => `${username}@example.com`);
const clients = [];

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

async function connectSocket(user) {
  const socket = createSocketClient(origin, {
    path: "/socket.io/",
    forceNew: true,
    reconnection: false,
    transports: ["websocket"],
    extraHeaders: {
      Cookie: user.cookie,
      Origin: origin,
    },
  });
  const messages = [];
  socket.on("chat:message", (message) => messages.push(message));
  const client = { socket, messages };
  clients.push(client);

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for session:ready")), 10_000);
    socket.once("session:ready", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });

  return client;
}

function waitForMessage(client, predicate) {
  const existing = client.messages.find(predicate);
  if (existing) return Promise.resolve(existing);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.socket.off("chat:message", onMessage);
      reject(new Error("Timed out waiting for chat:message"));
    }, 5_000);
    const onMessage = (message) => {
      if (!predicate(message)) return;
      clearTimeout(timer);
      client.socket.off("chat:message", onMessage);
      resolve(message);
    };
    client.socket.on("chat:message", onMessage);
  });
}

async function listConversations(user) {
  const result = await request("/api/messages/conversations", { user });
  expectStatus(result, 200, "list conversations");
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

  const sentRequest = await request("/api/friends/requests", {
    user: a,
    method: "POST",
    body: { username: b.username },
  });
  expectStatus(sentRequest, 201, "send friend request");
  const accepted = await request(
    `/api/friends/requests/${sentRequest.data.requestId}/accept`,
    { user: b, method: "POST" },
  );
  expectStatus(accepted, 200, "accept friend request");
  const friendsResult = await request("/api/me/friends", { user: a });
  expectStatus(friendsResult, 200, "list friends");
  const friend = friendsResult.data.friends.find(({ username }) => username === b.username);
  assert.ok(friend, "accepted friend was not returned");
  pass("A and B are friends");

  const [aFirstTab, aSecondTab, bTab, cTab] = await Promise.all([
    connectSocket(a),
    connectSocket(a),
    connectSocket(b),
    connectSocket(c),
  ]);
  const since = new Date(Date.now() - 10_000).toISOString();
  const firstMessageResult = await request("/api/messages", {
    user: a,
    method: "POST",
    body: { receiverId: friend.id, content: "  hello  " },
  });
  expectStatus(firstMessageResult, 201, "send message");
  const firstMessage = firstMessageResult.data;
  assert.equal(firstMessage.content, "hello");
  assert.deepEqual(await waitForMessage(aSecondTab, ({ id }) => id === firstMessage.id), firstMessage);
  assert.deepEqual(await waitForMessage(bTab, ({ id }) => id === firstMessage.id), firstMessage);
  assert.deepEqual(await waitForMessage(aFirstTab, ({ id }) => id === firstMessage.id), firstMessage);
  await delay(100);
  assert.deepEqual(cTab.messages, [], "a non-friend received a chat event");
  pass("saved message is delivered over Socket.IO to both users' tabs, not C");

  const emptyMessage = await request("/api/messages", {
    user: a,
    method: "POST",
    body: { receiverId: friend.id, content: "   " },
  });
  expectStatus(emptyMessage, 400, "reject empty message");
  const longMessage = await request("/api/messages", {
    user: a,
    method: "POST",
    body: { receiverId: friend.id, content: "x".repeat(501) },
  });
  expectStatus(longMessage, 400, "reject message longer than 500 characters");
  const notFriends = await request("/api/messages", {
    user: c,
    method: "POST",
    body: { receiverId: friend.id, content: "not a friend" },
  });
  expectStatus(notFriends, 403, "reject message to a non-friend");
  pass("empty, oversized, and non-friend messages are rejected");

  const literalHtmlResult = await request("/api/messages", {
    user: a,
    method: "POST",
    body: { receiverId: friend.id, content: "<b>hi</b>" },
  });
  expectStatus(literalHtmlResult, 201, "send literal HTML text");
  assert.equal(literalHtmlResult.data.content, "<b>hi</b>");
  pass("message content is stored as text without HTML transformation");

  const nextMessageResult = await request("/api/messages", {
    user: a,
    method: "POST",
    body: { receiverId: friend.id, content: "second" },
  });
  expectStatus(nextMessageResult, 201, "send second message");

  const bFriendsResult = await request("/api/me/friends", { user: b });
  expectStatus(bFriendsResult, 200, "list B's friends");
  const aProfile = bFriendsResult.data.friends.find(({ username }) => username === a.username);
  assert.ok(aProfile, "B does not list A as a friend");

  const historyUrl = `/api/messages?friendId=${aProfile.id}`;
  let historyResult = await request(`${historyUrl}&limit=2`, { user: b });
  expectStatus(historyResult, 200, "load paginated history");
  assert.equal(historyResult.data.messages.length, 2);
  assert.equal(historyResult.data.hasMore, true);
  assert.deepEqual(
    historyResult.data.messages.map(({ content }) => content),
    ["<b>hi</b>", "second"],
  );
  const olderPage = await request(
    `${historyUrl}&limit=2&cursor=${historyResult.data.nextCursor}`,
    { user: b },
  );
  expectStatus(olderPage, 200, "load older history page");
  assert.equal(olderPage.data.messages.length, 1);
  assert.equal(olderPage.data.messages[0].id, firstMessage.id);
  assert.equal(olderPage.data.hasMore, false);

  historyResult = await request(`${historyUrl}&limit=2&since=${encodeURIComponent(since)}`, {
    user: b,
  });
  expectStatus(historyResult, 200, "catch up from timestamp");
  assert.equal(historyResult.data.hasMore, true);
  const catchupPage = await request(
    `${historyUrl}&limit=2&since=${encodeURIComponent(since)}&cursor=${historyResult.data.nextCursor}`,
    { user: b },
  );
  expectStatus(catchupPage, 200, "continue catch-up page");
  assert.equal(catchupPage.data.messages.length, 1);
  assert.equal(catchupPage.data.messages[0].content, "second");
  pass("history is oldest-first and supports older-page and since catch-up cursors");

  let conversations = await listConversations(b);
  assert.equal(conversations.length, 1);
  assert.equal(conversations[0].friend.id, aProfile.id);
  assert.equal(conversations[0].unreadCount, 3);
  assert.equal(conversations[0].lastMessage.content, "second");

  const markRead = await request(`/api/messages/conversations/${aProfile.id}/read`, {
    user: b,
    method: "POST",
  });
  expectStatus(markRead, 204, "mark conversation read");
  conversations = await listConversations(b);
  assert.equal(conversations[0].unreadCount, 0);
  pass("conversation unread count clears after marking messages read");

  const removed = await request(`/api/me/friends/${friend.id}`, {
    user: a,
    method: "DELETE",
  });
  expectStatus(removed, 204, "remove friendship");
  const refusedAfterRemoval = await request("/api/messages", {
    user: a,
    method: "POST",
    body: { receiverId: friend.id, content: "after removal" },
  });
  expectStatus(refusedAfterRemoval, 403, "refuse new message after friend removal");
  const oldHistory = await request(historyUrl, { user: b });
  expectStatus(oldHistory, 200, "preserve old conversation after friend removal");
  assert.equal(oldHistory.data.messages.length, 3);
  pass("old history remains available after removal; new messages are refused");

  const unauthenticated = await request("/api/messages/conversations");
  expectStatus(unauthenticated, 401, "reject unauthenticated request");
  pass("chat routes require a session");
}

let testError;
let cleanupError;
try {
  await runAcceptanceFlow();
} catch (error) {
  testError = error;
} finally {
  for (const client of clients) {
    client.socket.disconnect();
  }
  try {
    cleanupUsers();
  } catch (error) {
    cleanupError = error;
  }
}

if (testError) {
  console.error("messages-api: acceptance test failed:", testError);
}
if (cleanupError) {
  console.error("messages-api: test-user cleanup failed:", cleanupError);
}
if (testError || cleanupError) {
  process.exitCode = 1;
} else {
  console.log("messages-api: all acceptance checks passed; temporary users removed");
}
