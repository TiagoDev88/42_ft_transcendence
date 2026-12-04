import assert from "node:assert/strict";
import { test } from "node:test";
import { INTERNAL_API_SECRET_HEADER } from "@juno/shared";
import {
  createSessionMiddleware,
  fetchSessionUser,
  SessionValidationError,
} from "../src/session.js";

const config = {
  webInternalUrl: "http://web:3000",
  internalApiSecret: "test-secret",
};
const friendId = "22222222-2222-4222-8222-222222222222";

function sessionAndFriendsFetcher(
  userResponse: Response = Response.json({
    id: "user-1",
    username: "edgar",
    name: "Edgar",
  }),
  friendsResponse: Response = Response.json({
    friends: [{ id: friendId }],
    receivedRequests: [],
    sentRequests: [],
  }),
): typeof fetch {
  return async (input) => {
    const url = String(input);
    if (url === "http://web:3000/internal/session") {
      return userResponse;
    }
    if (url === "http://web:3000/api/me/friends") {
      return friendsResponse;
    }
    throw new Error(`Unexpected request URL: ${url}`);
  };
}

test("forwards the handshake cookie and internal secret to web", async () => {
  let sessionChecked = false;
  const user = await fetchSessionUser(
    "better-auth.session_token=session-token",
    config,
    async (input, init) => {
      assert.equal(init?.method, "GET");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("cookie"), "better-auth.session_token=session-token");
      if (String(input) === "http://web:3000/internal/session") {
        assert.equal(headers.get(INTERNAL_API_SECRET_HEADER), "test-secret");
        sessionChecked = true;
        return Response.json({ id: "user-1", username: "edgar", name: "Edgar" });
      }

      assert.equal(String(input), "http://web:3000/api/me/friends");
      assert.equal(headers.get(INTERNAL_API_SECRET_HEADER), null);
      assert.equal(sessionChecked, true);
      return Response.json({
        friends: [{ id: friendId }],
        receivedRequests: [],
        sentRequests: [],
      });
    },
  );

  assert.deepEqual(user, {
    id: "user-1",
    username: "edgar",
    name: "Edgar",
    friendIds: [friendId],
  });
});

test("rejects a missing cookie without calling web", async () => {
  await assert.rejects(
    fetchSessionUser(undefined, config, async () => {
      assert.fail("web should not be called without a cookie");
    }),
    (error: unknown) =>
      error instanceof SessionValidationError && error.code === "unauthorized",
  );
});

test("maps an invalid session response to unauthorized", async () => {
  await assert.rejects(
    fetchSessionUser(
      "invalid=session",
      config,
      sessionAndFriendsFetcher(new Response(null, { status: 401 })),
    ),
    (error: unknown) =>
      error instanceof SessionValidationError && error.code === "unauthorized",
  );
});

test("maps an unavailable web service to unavailable", async () => {
  await assert.rejects(
    fetchSessionUser("session=valid", config, async () => {
      throw new TypeError("connection refused");
    }),
    (error: unknown) =>
      error instanceof SessionValidationError && error.code === "unavailable",
  );
});

test("rejects malformed session data as unavailable", async () => {
  await assert.rejects(
    fetchSessionUser(
      "session=valid",
      config,
      sessionAndFriendsFetcher(Response.json({ id: "user-1", username: "edgar" })),
    ),
    (error: unknown) =>
      error instanceof SessionValidationError && error.code === "unavailable",
  );
});

test("degrades a malformed friend list to an empty friend list", async () => {
  const user = await fetchSessionUser(
    "session=valid",
    config,
    sessionAndFriendsFetcher(
      undefined,
      Response.json({ friends: [{ id: "not-a-uuid" }] }),
    ),
  );

  assert.deepEqual(user.friendIds, []);
});

test("degrades a friends request failure to an empty friend list", async () => {
  const user = await fetchSessionUser(
    "session=valid",
    config,
    async (input) => {
      if (String(input) === "http://web:3000/internal/session") {
        return Response.json({ id: "user-1", username: "edgar", name: "Edgar" });
      }
      throw new TypeError("connection refused");
    },
  );

  assert.deepEqual(user.friendIds, []);
});

test("stores the validated user on the socket before accepting the connection", async () => {
  const socket = {
    handshake: { headers: { cookie: "session=valid" } },
    data: {},
  };
  let middlewareError: Error | undefined;
  const middleware = createSessionMiddleware(
    config,
    sessionAndFriendsFetcher(),
  );

  await middleware(socket, (error) => {
    middlewareError = error;
  });

  assert.equal(middlewareError, undefined);
  assert.deepEqual(socket.data.user, {
    id: "user-1",
    username: "edgar",
    name: "Edgar",
    friendIds: [friendId],
  });
});

test("rejects the socket when web refuses the session", async () => {
  const socket = {
    handshake: { headers: { cookie: "session=invalid" } },
    data: {},
  };
  let middlewareError: Error | undefined;
  const middleware = createSessionMiddleware(
    config,
    sessionAndFriendsFetcher(new Response(null, { status: 401 })),
  );

  await middleware(socket, (error) => {
    middlewareError = error;
  });

  assert.equal(middlewareError?.message, "unauthorized");
});
