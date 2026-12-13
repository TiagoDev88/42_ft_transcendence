import assert from "node:assert/strict";
import { test } from "node:test";

import { isStatusAuthorized, parseBasicAuth, statusUnauthorized, type StatusAuthEnv } from "../src/lib/status-auth";

// Status page login (#61): HTTP Basic against STATUS_PAGE_USER/PASSWORD.

const env: StatusAuthEnv = { STATUS_PAGE_USER: "admin", STATUS_PAGE_PASSWORD: "s3cret:with:colons" };
const basic = (value: string) => `Basic ${Buffer.from(value, "utf8").toString("base64")}`;

test("accepts the credentials from .env (password may contain colons)", () => {
  assert.equal(isStatusAuthorized(basic("admin:s3cret:with:colons"), env), true);
});

test("refuses a wrong password, a wrong user, or no header", () => {
  assert.equal(isStatusAuthorized(basic("admin:wrong"), env), false);
  assert.equal(isStatusAuthorized(basic("root:s3cret:with:colons"), env), false);
  assert.equal(isStatusAuthorized(null, env), false);
});

test("refuses other schemes and malformed values", () => {
  assert.equal(isStatusAuthorized("Bearer s3cret", env), false);
  assert.equal(isStatusAuthorized("Basic", env), false);
  assert.equal(isStatusAuthorized("Basic !!!", env), false);
  assert.equal(parseBasicAuth(basic("no-colon")), null);
});

test("user defaults to admin", () => {
  const noUser = { STATUS_PAGE_PASSWORD: "pw" };
  assert.equal(isStatusAuthorized(basic("admin:pw"), noUser), true);
});

test("locked when no password is configured, even with an empty password", () => {
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal(isStatusAuthorized(basic("admin:"), { STATUS_PAGE_USER: "admin" }), false);
    assert.equal(isStatusAuthorized(basic("admin:"), { STATUS_PAGE_PASSWORD: "" }), false);
  } finally {
    console.error = original;
  }
});

test("the 401 asks the browser for Basic credentials and is not cached", () => {
  const response = statusUnauthorized();
  assert.equal(response.status, 401);
  assert.match(response.headers.get("www-authenticate") ?? "", /^Basic realm="JUNO status"/);
  assert.equal(response.headers.get("cache-control"), "no-store");
});
