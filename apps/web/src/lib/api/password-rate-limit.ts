import { createRateLimiter, rateLimitResponse } from "@/lib/api/rate-limit";

// Limits on password guessing. Our own routes call Better Auth through
// auth.api.*, which skips Better Auth's rate limit (it only covers its HTTP
// routes), so without this a guesser could try passwords as fast as the server
// answers (#227 review).
//
// - Log in: 5 tries per minute per email. Not per IP: every client reaches `web`
//   through nginx with the same IP, so a per-IP limit would be one limit for
//   everybody (nginx keeps a wide per-IP backstop, #196).
// - Current password (change password, link 42): 5 tries per minute per user,
//   one counter for both routes, so a stolen session cookie gets 5 guesses per
//   minute in total and not 5 on each route.
//
// Every try counts, right or wrong, and it is counted before the password is
// checked. check() is synchronous (no await between reading and raising the
// counter), so requests sent at the same moment cannot all pass.
//
// The cost: someone who knows a victim's email can keep that email at the limit
// and stop the victim from logging in with the password, a minute at a time.
// Sessions already open and "Sign in with 42" still work. The counters live in
// memory (one `web` server, auth D-3) and a restart resets them.

export const PASSWORD_TRY_LIMIT = 5;
export const PASSWORD_TRY_WINDOW_MS = 60_000;

// globalThis survives hot reload in dev (like lib/api/rate-limit.ts), so saving
// a file does not reset the counters.
const globalForLimits = globalThis as unknown as {
  loginLimiter?: ReturnType<typeof createRateLimiter>;
  currentPasswordLimiter?: ReturnType<typeof createRateLimiter>;
};
const options = { limit: PASSWORD_TRY_LIMIT, windowMs: PASSWORD_TRY_WINDOW_MS };
const loginLimiter = globalForLimits.loginLimiter ?? createRateLimiter(options);
const currentPasswordLimiter =
  globalForLimits.currentPasswordLimiter ?? createRateLimiter(options);
globalForLimits.loginLimiter = loginLimiter;
globalForLimits.currentPasswordLimiter = currentPasswordLimiter;

/** The counter key of a login email: "  Ana@X.pt " and "ana@x.pt" share one counter. */
export function loginLimitKey(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Counts one login try for this email. Returns the 429 answer (D-2 format, with
 * Retry-After) when it is over the limit, or null when the try may go on. The
 * email does not have to belong to an account: every email gets the same
 * answer, so the limit does not tell anyone which accounts exist.
 */
export function checkLoginLimit(email: string): Response | null {
  const result = loginLimiter.check(loginLimitKey(email));
  return result.ok ? null : rateLimitResponse(result);
}

/**
 * Counts one try of this user's current password (PUT /api/me/password and
 * POST /api/me/link-42 share it). Returns the 429 answer, or null.
 */
export function checkCurrentPasswordLimit(userId: string): Response | null {
  const result = currentPasswordLimiter.check(userId);
  return result.ok ? null : rateLimitResponse(result);
}
