import { FORM_ERROR_KEY, type ApiErrors } from "@juno/shared";

// Rate limit of the Public API (#46, auth D-3): 60 requests per minute per user,
// counted over all of that user's API keys together. Counting per key would let
// someone with 5 keys make 300 requests per minute. Over the limit the route
// answers 429 and the handler never runs.
//
// Fixed window: each user gets a counter and the time their minute ends. When
// that time passes, the next request starts a new minute at 1. Simple to explain
// and one small object per user. The cost: a client can send 60 at the end of
// one minute and 60 at the start of the next. That is fine for our API.
//
// The counters live in memory: there is a single `web` server (D-3). A restart
// resets them.

export const RATE_LIMIT = 60;
export const RATE_LIMIT_WINDOW_MS = 60_000;

export type RateLimitResult = {
  /** false when this request is over the limit (answer 429). */
  ok: boolean;
  /** Requests allowed per window. */
  limit: number;
  /** Requests left in this window, after this one. */
  remaining: number;
  /** When the window ends, in milliseconds since 1970 (same clock as `now`). */
  resetAt: number;
  /** Seconds until the window ends, at least 1. Goes into `Retry-After`. */
  retryAfter: number;
};

type Window = { count: number; resetAt: number };

type RateLimiterOptions = {
  limit?: number;
  windowMs?: number;
  /** The clock. Tests pass a fake one to move time without waiting. */
  now?: () => number;
};

export function createRateLimiter({
  limit = RATE_LIMIT,
  windowMs = RATE_LIMIT_WINDOW_MS,
  now = Date.now,
}: RateLimiterOptions = {}) {
  const windows = new Map<string, Window>();
  let nextCleanup = 0;

  // Deletes the windows that already ended, so the Map does not keep a counter
  // for every user that ever made a request. Runs at most once per window.
  function cleanup(time: number) {
    if (time < nextCleanup) return;
    for (const [userId, window] of windows) {
      if (window.resetAt <= time) windows.delete(userId);
    }
    nextCleanup = time + windowMs;
  }

  /** Counts one request of this user (with any of their keys) and says if it is allowed. */
  function check(userId: string): RateLimitResult {
    const time = now();
    cleanup(time);

    let window = windows.get(userId);
    if (!window || window.resetAt <= time) {
      window = { count: 0, resetAt: time + windowMs };
      windows.set(userId, window);
    }

    // Refused requests are not counted: the counter stops at the limit.
    const ok = window.count < limit;
    if (ok) window.count++;

    return {
      ok,
      limit,
      remaining: limit - window.count,
      resetAt: window.resetAt,
      retryAfter: Math.max(1, Math.ceil((window.resetAt - time) / 1000)),
    };
  }

  return {
    check,
    /** How many users have a counter in memory. Only for the tests. */
    size: () => windows.size,
  };
}

// The limiter the app uses. globalThis survives hot reload in dev (like
// lib/prisma.ts), so saving a file does not reset the counters.
const globalForRateLimit = globalThis as unknown as {
  apiRateLimiter?: ReturnType<typeof createRateLimiter>;
};
const limiter = globalForRateLimit.apiRateLimiter ?? createRateLimiter();
globalForRateLimit.apiRateLimiter = limiter;

/** Counts one request of this user (the key's owner) against the 60 per minute. */
export function checkRateLimit(userId: string): RateLimitResult {
  return limiter.check(userId);
}

/**
 * Adds the limit headers to a response, so a client knows where it stands:
 * X-RateLimit-Limit, X-RateLimit-Remaining and X-RateLimit-Reset (Unix time in
 * seconds, when the window ends), the names GitHub's API uses.
 */
export function setRateLimitHeaders(headers: Headers, result: RateLimitResult): void {
  headers.set("X-RateLimit-Limit", String(result.limit));
  headers.set("X-RateLimit-Remaining", String(result.remaining));
  headers.set("X-RateLimit-Reset", String(Math.ceil(result.resetAt / 1000)));
}

/** The 429 answer: error format of D-2, the limit headers and `Retry-After`. */
export function rateLimitResponse(result: RateLimitResult): Response {
  const seconds = result.retryAfter === 1 ? "1 second" : `${result.retryAfter} seconds`;
  const body: ApiErrors = {
    errors: {
      [FORM_ERROR_KEY]: `Too many requests: the limit is ${result.limit} per minute. Try again in ${seconds}.`,
    },
  };
  const response = Response.json(body, { status: 429 });
  setRateLimitHeaders(response.headers, result);
  response.headers.set("Retry-After", String(result.retryAfter));
  return response;
}
