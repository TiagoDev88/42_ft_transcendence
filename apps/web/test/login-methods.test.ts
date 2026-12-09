import assert from "node:assert/strict";
import { test } from "node:test";
import { loginMethodsFrom } from "../src/lib/api/login-methods";

// What Edit profile shows for each kind of user (#128).

test("password user, 42 not linked", () => {
  assert.deepEqual(loginMethodsFrom([{ providerId: "credential", password: "hash" }], true), {
    password: true,
    intra42: false,
    intra42Available: true,
  });
});

test("password user with 42 linked", () => {
  const accounts = [
    { providerId: "credential", password: "hash" },
    { providerId: "intra42", password: null },
  ];
  assert.deepEqual(loginMethodsFrom(accounts, true), { password: true, intra42: true, intra42Available: true });
});

test("user who only signs in with 42 has no password", () => {
  assert.deepEqual(loginMethodsFrom([{ providerId: "intra42", password: null }], true), {
    password: false,
    intra42: true,
    intra42Available: true,
  });
});

test("a credential row without a hash is not a password", () => {
  assert.equal(loginMethodsFrom([{ providerId: "credential", password: null }], false).password, false);
});

test("42 not set up on this server", () => {
  assert.equal(loginMethodsFrom([], false).intra42Available, false);
});
