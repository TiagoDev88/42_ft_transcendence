import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createSessionMiddleware,
  fetchSessionUser,
  INTERNAL_API_SECRET_HEADER,
  SessionValidationError,
} from "../src/session.js";

const config = {
  webInternalUrl: "http://web:3000",
  internalApiSecret: "test-secret",
};

test("forwards the handshake cookie and internal secret to web", async () => {
  const user = await fetchSessionUser("better-auth.session_token=session-token", config, async (input, init) => {
    assert.equal(String(input), "http://web:3000/internal/session");
    assert.equal(init?.method, "GET");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("cookie"), "better-auth.session_token=session-token");
    assert.equal(headers.get(INTERNAL_API_SECRET_HEADER), "test-secret");
    return Response.json({ id: "user-1", username: "edgar", name: "Edgar" });
  });

  assert.deepEqual(user, { id: "user-1", username: "edgar", name: "Edgar" });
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
    fetchSessionUser("invalid=session", config, async () => new Response(null, { status: 401 })),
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
    fetchSessionUser("session=valid", config, async () =>
      Response.json({ id: "user-1", username: "edgar" }),
    ),
    (error: unknown) =>
      error instanceof SessionValidationError && error.code === "unavailable",
  );
});

test("stores the validated user on the socket before accepting the connection", async () => {
  const socket = {
    handshake: { headers: { cookie: "session=valid" } },
    data: {},
  };
  let middlewareError: Error | undefined;
  const middleware = createSessionMiddleware(config, async () =>
    Response.json({ id: "user-1", username: "edgar", name: "Edgar" }),
  );

  await middleware(socket, (error) => {
    middlewareError = error;
  });

  assert.equal(middlewareError, undefined);
  assert.deepEqual(socket.data.user, {
    id: "user-1",
    username: "edgar",
    name: "Edgar",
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
    async () => new Response(null, { status: 401 }),
  );

  await middleware(socket, (error) => {
    middlewareError = error;
  });

  assert.equal(middlewareError?.message, "unauthorized");
});
