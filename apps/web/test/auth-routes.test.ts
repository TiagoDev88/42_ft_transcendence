import assert from "node:assert/strict";
import { test } from "node:test";
import { isAllowedAuthRoute } from "../src/lib/auth-routes";

// Allowlist of Better Auth's HTTP routes (#216). The route handler passes
// request.method and request.url, so the tests build a real Request the same way.
// The smoke test (scripts/smoke/better-auth-routes.sh) checks every path
// Better Auth has against the running stack.

const ORIGIN = "https://localhost:8443";

function allowed(method: string, path: string): boolean {
  const request = new Request(ORIGIN + path, { method });
  return isAllowedAuthRoute(request.method, request.url);
}

test("POST /api/auth/sign-out is allowed", () => {
  assert.equal(allowed("POST", "/api/auth/sign-out"), true);
});

test("a query string does not change the path", () => {
  assert.equal(allowed("POST", "/api/auth/sign-out?next=/"), true);
  assert.equal(allowed("POST", "/api/auth/verify-password?p=/api/auth/sign-out"), false);
});

test("the method must match: GET /sign-out is refused", () => {
  assert.equal(allowed("GET", "/api/auth/sign-out"), false);
  // fetch writes "post" as "POST", so lowercase is the same request.
  assert.equal(allowed("post", "/api/auth/sign-out"), true);
});

test("routes the app does not use are refused", () => {
  for (const path of [
    "/verify-password",
    "/is-username-available",
    "/get-session",
    "/update-user",
    "/update-session",
    "/list-sessions",
    "/revoke-session",
    "/revoke-sessions",
    "/revoke-other-sessions",
    "/list-accounts",
    "/delete-user",
    "/change-email",
    "/request-password-reset",
    "/reset-password",
    "/callback/github",
    "/callback/google",
    "/sign-up/email",
    "/sign-in/email",
    "/sign-in/username",
    "/change-password",
    "/ok",
    "/error",
  ]) {
    assert.equal(allowed("GET", `/api/auth${path}`), false, `GET ${path}`);
    assert.equal(allowed("POST", `/api/auth${path}`), false, `POST ${path}`);
  }
});

test("OAuth (#126): POST /sign-in/social and GET /callback/intra42 only", () => {
  assert.equal(allowed("POST", "/api/auth/sign-in/social"), true);
  assert.equal(allowed("GET", "/api/auth/callback/intra42?code=x&state=y"), true);
  assert.equal(allowed("GET", "/api/auth/sign-in/social"), false);
  // form_post callback: 42 does not use it, so it stays closed.
  assert.equal(allowed("POST", "/api/auth/callback/intra42"), false);
  for (const path of [
    "/api/auth/callback/",
    "/api/auth/callback/intra42/",
    "/api/auth/callback/42",
    "/api/auth/callback/Intra42",
    "/api/auth/callback/intra42/x",
    "/api/auth/callback/intra420",
    "/api/auth/callback/%69ntra42",
    "/api/auth/callback//intra42",
    "/api/auth/sign-in/social/",
    "/api/auth/sign-in/Social",
    "/api/auth/sign-in/oauth2",
    "/api/auth/link-social/",
    "/api/auth/Link-Social",
    "/api/auth/unlink-account",
    "/api/auth/list-accounts",
  ]) {
    assert.equal(allowed("GET", path), false, `GET ${path}`);
    assert.equal(allowed("POST", path), false, `POST ${path}`);
  }
});

test("linking (#128) goes through /api/me/link-42: /link-social stays closed", () => {
  assert.equal(allowed("POST", "/api/auth/link-social"), false);
  assert.equal(allowed("GET", "/api/auth/link-social"), false);
});

test("other spellings of /sign-out are refused", () => {
  for (const path of [
    "/api/auth//sign-out",
    "//api/auth/sign-out",
    "/api/auth/sign-out/",
    "/api/auth/sign-out//",
    "/api/auth/Sign-Out",
    "/api/auth/SIGN-OUT",
    "/api/AUTH/sign-out",
    "/api/auth%2Fsign-out",
    "/api/auth/%2Fsign-out",
    "/api/auth/sign%2Dout",
    "/api/auth/%73ign-out",
    "/api/auth/sign-out%00",
    "/api/auth/sign-out%20",
    "/api/auth/sign-out;x",
    "/api/auth/sign-out.json",
    "/api/auth",
    "/api/auth/",
  ]) {
    assert.equal(allowed("POST", path), false, path);
  }
});

test("dot segments are resolved before the check, so they cannot escape it", () => {
  // The URL parser turns these into /api/auth/verify-password: refused.
  assert.equal(allowed("POST", "/api/auth/sign-out/../verify-password"), false);
  assert.equal(allowed("POST", "/api/auth/sign-out/%2e%2e/verify-password"), false);
  assert.equal(allowed("POST", "/api/auth/sign-out/./../update-user"), false);
  // And these into /api/auth/sign-out, which is what Better Auth sees too.
  assert.equal(allowed("POST", "/api/auth/x/../sign-out"), true);
  assert.equal(allowed("POST", "/api/auth/./sign-out"), true);
});

test("an invalid URL is refused", () => {
  assert.equal(isAllowedAuthRoute("POST", "not a url"), false);
  assert.equal(isAllowedAuthRoute("POST", "/api/auth/sign-out"), false);
});
