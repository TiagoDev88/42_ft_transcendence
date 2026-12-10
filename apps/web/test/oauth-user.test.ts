import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidUsername, oauthDisplayName, pickFreeUsername, usernameBase } from "../src/lib/oauth-user";

// Username and name for users created by an OAuth login (#126).

test("a 42 email keeps the login as the username", () => {
  assert.equal(usernameBase("tmonteir@student.42lisboa.com"), "tmonteir");
});

test("characters outside a-z, 0-9 and _ become _, and the result follows the sign-up rule", () => {
  assert.equal(usernameBase("Tiago.Monteiro-42@gmail.com"), "tiago_monteiro_42");
  assert.equal(usernameBase("jean--luc..@x.fr"), "jean_luc");
  assert.equal(usernameBase("ÁNA+test@x.pt"), "na_test");
  for (const email of ["Tiago.Monteiro-42@gmail.com", "a@b.c", "@x", "", "_._@x", "ÁÉÍ@x", "x".repeat(64) + "@x"]) {
    assert.equal(isValidUsername(usernameBase(email)), true, email);
  }
});

test("too short becomes user..., too long is cut to 20", () => {
  assert.equal(usernameBase("ab@x.pt"), "userab");
  assert.equal(usernameBase("@x.pt"), "user");
  assert.equal(usernameBase("a".repeat(30) + "@x.pt"), "a".repeat(20));
});

test("a free base is used as it is", async () => {
  assert.equal(await pickFreeUsername("tmonteir", async () => false), "tmonteir");
});

test("a taken base gets _ and 4 digits, still at most 20 characters", async () => {
  const taken = new Set(["tmonteir", "a".repeat(20)]);
  const short = await pickFreeUsername("tmonteir", async (u) => taken.has(u));
  assert.match(short ?? "", /^tmonteir_\d{4}$/);
  const long = await pickFreeUsername("a".repeat(20), async (u) => taken.has(u));
  assert.match(long ?? "", /^a{15}_\d{4}$/);
  assert.equal(isValidUsername(long ?? ""), true);
});

test("gives up (null) when every try is taken, instead of looping forever", async () => {
  let calls = 0;
  const result = await pickFreeUsername("tmonteir", async () => {
    calls++;
    return true;
  });
  assert.equal(result, null);
  assert.equal(calls, 11);
});

test("the provider name follows the profile rules, otherwise the username is used", () => {
  assert.equal(oauthDisplayName("Tiago Monteiro", "tmonteir"), "Tiago Monteiro");
  assert.equal(oauthDisplayName("  Tiago  ", "tmonteir"), "Tiago");
  assert.equal(oauthDisplayName("x".repeat(51), "tmonteir"), "tmonteir");
  assert.equal(oauthDisplayName("", "tmonteir"), "tmonteir");
  assert.equal(oauthDisplayName("a\u202Egnp.exe", "tmonteir"), "tmonteir");
  assert.equal(oauthDisplayName("\u200B", "tmonteir"), "tmonteir");
  assert.equal(oauthDisplayName(undefined, "tmonteir"), "tmonteir");
  assert.equal(oauthDisplayName(42, "tmonteir"), "tmonteir");
});
