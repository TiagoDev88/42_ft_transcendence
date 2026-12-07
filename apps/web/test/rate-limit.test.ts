import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RATE_LIMIT,
  createRateLimiter,
  rateLimitResponse,
  setRateLimitHeaders,
} from "../src/lib/api/rate-limit";

// The limiter alone (#46): counters per user id, with a fake clock.

const ANA = "11111111-1111-4111-8111-111111111111";
const BRUNO = "22222222-2222-4222-8222-222222222222";
const CARLA = "33333333-3333-4333-8333-333333333333";

// A clock the test moves by hand, so no test waits a real minute.
function fakeClock(start = 1_000_000) {
  let time = start;
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

test("allows 60 requests in a minute and refuses the 61st", () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });

  for (let i = 1; i <= RATE_LIMIT; i++) {
    const result = limiter.check(ANA);
    assert.equal(result.ok, true, `request ${i}`);
    assert.equal(result.remaining, RATE_LIMIT - i);
  }

  const refused = limiter.check(ANA);
  assert.equal(refused.ok, false);
  assert.equal(refused.remaining, 0);
  assert.equal(refused.limit, 60);
});

test("a new minute starts the count again", () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });
  for (let i = 0; i <= RATE_LIMIT; i++) limiter.check(ANA);
  assert.equal(limiter.check(ANA).ok, false);

  clock.advance(59_999); // still the same minute
  assert.equal(limiter.check(ANA).ok, false);

  clock.advance(1); // the minute is over
  const result = limiter.check(ANA);
  assert.equal(result.ok, true);
  assert.equal(result.remaining, RATE_LIMIT - 1);
});

test("refused requests do not push the reset further away", () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });
  const first = limiter.check(ANA);
  for (let i = 0; i < 100; i++) limiter.check(ANA);
  assert.equal(limiter.check(ANA).resetAt, first.resetAt);
});

test("each user has their own counter", () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });
  for (let i = 0; i < RATE_LIMIT; i++) limiter.check(ANA);
  assert.equal(limiter.check(ANA).ok, false);

  const other = limiter.check(BRUNO);
  assert.equal(other.ok, true);
  assert.equal(other.remaining, RATE_LIMIT - 1);
});

test("retryAfter counts the seconds left in the window, at least 1", () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });
  assert.equal(limiter.check(ANA).retryAfter, 60);

  clock.advance(20_500);
  assert.equal(limiter.check(ANA).retryAfter, 40); // 39.5 s, rounded up

  clock.advance(39_499);
  assert.equal(limiter.check(ANA).retryAfter, 1); // 1 ms left
});

test("old windows are removed so the Map does not grow forever", () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });
  for (let n = 1; n <= 100; n++) limiter.check(`user-${n}`);
  assert.equal(limiter.size(), 100);

  clock.advance(60_000); // every window has ended
  limiter.check("user-500");
  assert.equal(limiter.size(), 1); // only the user who just asked
});

test("cleanup keeps windows that are still running", () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ now: clock.now });
  limiter.check(ANA);
  clock.advance(30_000);
  limiter.check(BRUNO);

  clock.advance(30_000); // Ana's window ended, Bruno's has 30 s left
  limiter.check(CARLA);
  assert.equal(limiter.size(), 2);
  assert.equal(limiter.check(BRUNO).remaining, RATE_LIMIT - 2); // his count was kept
});

test("limit and window can be changed", () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({ limit: 2, windowMs: 1_000, now: clock.now });
  assert.equal(limiter.check(ANA).ok, true);
  assert.equal(limiter.check(ANA).ok, true);
  assert.equal(limiter.check(ANA).ok, false);
  clock.advance(1_000);
  assert.equal(limiter.check(ANA).ok, true);
});

test("setRateLimitHeaders writes the X-RateLimit-* headers", () => {
  const headers = new Headers();
  setRateLimitHeaders(headers, { ok: true, limit: 60, remaining: 42, resetAt: 1_700_000_000_500, retryAfter: 30 });
  assert.equal(headers.get("X-RateLimit-Limit"), "60");
  assert.equal(headers.get("X-RateLimit-Remaining"), "42");
  assert.equal(headers.get("X-RateLimit-Reset"), "1700000001"); // seconds, rounded up
});

test("rateLimitResponse answers 429 in the error format of D-2", async () => {
  const response = rateLimitResponse({ ok: false, limit: 60, remaining: 0, resetAt: 1_700_000_000_000, retryAfter: 23 });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "23");
  assert.equal(response.headers.get("X-RateLimit-Remaining"), "0");
  assert.match(response.headers.get("Content-Type") ?? "", /application\/json/);
  assert.deepEqual(await response.json(), {
    errors: { _: "Too many requests: the limit is 60 per minute. Try again in 23 seconds." },
  });
});

test("rateLimitResponse says 1 second, not 1 seconds", async () => {
  const response = rateLimitResponse({ ok: false, limit: 60, remaining: 0, resetAt: 0, retryAfter: 1 });
  const body = (await response.json()) as { errors: Record<string, string> };
  assert.match(body.errors._, /Try again in 1 second\.$/);
});
