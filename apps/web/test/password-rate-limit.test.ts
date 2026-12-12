import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PASSWORD_TRY_LIMIT,
  checkCurrentPasswordLimit,
  checkLoginLimit,
  loginLimitKey,
} from "../src/lib/api/password-rate-limit";

// Limits on password guessing (#227 review): 5 login tries per minute per email,
// 5 tries of the current password per minute per user (Change password and
// Link 42 together). The limiters are shared by the whole app, so each test uses
// its own emails and user ids. The window itself is tested in rate-limit.test.ts.

async function assertTooMany(response: Response | null) {
  assert.ok(response, "expected a 429 answer");
  assert.equal(response.status, 429);
  const retryAfter = Number(response.headers.get("Retry-After"));
  assert.ok(retryAfter >= 1 && retryAfter <= 60, `Retry-After ${retryAfter}`);
  assert.equal(response.headers.get("X-RateLimit-Remaining"), "0");
  const body = (await response.json()) as { errors: Record<string, string> };
  assert.deepEqual(Object.keys(body.errors), ["_"]);
  assert.match(body.errors._, /^Too many requests: the limit is 5 per minute/);
}

test("the limit is 5 tries per minute", () => {
  assert.equal(PASSWORD_TRY_LIMIT, 5);
});

test("loginLimitKey trims and lower-cases the email", () => {
  assert.equal(loginLimitKey("  Ana.Silva@Example.TEST \n"), "ana.silva@example.test");
  assert.equal(loginLimitKey("ana@example.test"), "ana@example.test");
});

test("login: 5 tries of an email pass, the 6th answers 429 in the D-2 format", async () => {
  for (let i = 1; i <= 5; i++) {
    assert.equal(checkLoginLimit("six@example.test"), null, `try ${i}`);
  }
  await assertTooMany(checkLoginLimit("six@example.test"));
  // Still refused: a refused try does not open the door again.
  await assertTooMany(checkLoginLimit("six@example.test"));
});

test("login: case and spaces do not give an email more tries", async () => {
  const variants = [
    "case@example.test",
    "CASE@example.test",
    " Case@Example.Test",
    "case@EXAMPLE.TEST ",
    "cAsE@example.test",
  ];
  for (const email of variants) {
    assert.equal(checkLoginLimit(email), null, email);
  }
  await assertTooMany(checkLoginLimit("Case@example.test"));
});

test("login: another email has its own counter", async () => {
  for (let i = 1; i <= 5; i++) checkLoginLimit("full@example.test");
  await assertTooMany(checkLoginLimit("full@example.test"));
  assert.equal(checkLoginLimit("other@example.test"), null);
});

test("login: 20 tries at the same moment, exactly 5 pass", async () => {
  const answers = await Promise.all(
    Array.from({ length: 20 }, async () => checkLoginLimit("burst@example.test")),
  );
  assert.equal(answers.filter((answer) => answer === null).length, 5);
  assert.equal(answers.filter((answer) => answer?.status === 429).length, 15);
});

test("current password: 5 tries per user, the 6th answers 429", async () => {
  for (let i = 1; i <= 5; i++) {
    assert.equal(checkCurrentPasswordLimit("user-pw-1"), null, `try ${i}`);
  }
  await assertTooMany(checkCurrentPasswordLimit("user-pw-1"));
  assert.equal(checkCurrentPasswordLimit("user-pw-2"), null, "another user is not affected");
});

test("current password: the login limit and the current-password limit are separate", async () => {
  // A user id that looks like an email does not share the login counter.
  for (let i = 1; i <= 5; i++) checkLoginLimit("split@example.test");
  await assertTooMany(checkLoginLimit("split@example.test"));
  assert.equal(checkCurrentPasswordLimit("split@example.test"), null);
});

test("current password: 20 tries at the same moment, exactly 5 pass", async () => {
  const answers = await Promise.all(
    Array.from({ length: 20 }, async () => checkCurrentPasswordLimit("user-burst")),
  );
  assert.equal(answers.filter((answer) => answer === null).length, 5);
});
