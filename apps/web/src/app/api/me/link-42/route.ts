import { changePasswordSchema, toApiErrors } from "@juno/shared";
import { isAPIError } from "better-auth/api";
import { auth, intra42Enabled } from "@/lib/auth";
import { createRateLimiter, rateLimitResponse } from "@/lib/api/rate-limit";
import { readJsonBody } from "@/lib/api/read-json-body";
import { withUser } from "@/lib/api/require-user";

// Link 42 to my account (#128, auth D-5). Better Auth's own POST /link-social
// only checks that the session is valid, so a stolen session cookie could link
// the thief's 42 account, and they would keep a way in after the victim changes
// the password (#227 review). This route asks for the password first, like
// "Change password", then starts the 42 login. Answers { url }: the page sends
// the browser there, and 42 comes back to GET /api/auth/callback/intra42.
// Contract: docs/api/profile_routes.md, "Link 42".

const currentPasswordSchema = changePasswordSchema.pick({ currentPassword: true });

// auth.api.* skips Better Auth's rate limit, so without this someone with the
// session cookie could try passwords here as fast as they want. 5 tries per
// minute per user, in memory like the Public API limit (one `web` server).
const globalForLink = globalThis as unknown as {
  link42Limiter?: ReturnType<typeof createRateLimiter>;
};
const limiter = globalForLink.link42Limiter ?? createRateLimiter({ limit: 5, windowMs: 60_000 });
globalForLink.link42Limiter = limiter;

export const POST = withUser(async (request, user) => {
  if (!intra42Enabled) {
    return Response.json(
      { errors: { "_": "Sign in with 42 is not set up on this server" } },
      { status: 404 },
    );
  }

  // Counted before the password is checked: every try counts.
  const limit = limiter.check(user.id);
  if (!limit.ok) return rateLimitResponse(limit);

  // JSON only (415 / 400). auth.api.* skips Better Auth's Origin check, so this
  // is what stops a form on another site from calling the route (CSRF).
  const body = await readJsonBody(request);
  if (body instanceof Response) return body;

  const result = currentPasswordSchema.safeParse(body);
  if (!result.success) {
    return Response.json(toApiErrors(result.error), { status: 400 });
  }

  try {
    // The request headers carry the session cookie, so Better Auth checks the
    // password of the logged-in user. A user with no password (42 only) gets the
    // same answer as a wrong password: they already have 42 linked.
    await auth.api.verifyPassword({
      body: { password: result.data.currentPassword },
      headers: request.headers,
    });
  } catch (error) {
    if (isAPIError(error) && error.body?.code === "INVALID_PASSWORD") {
      return Response.json(
        { errors: { currentPassword: "Current password is incorrect" } },
        { status: 400 },
      );
    }
    console.error("Link 42 password check failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }

  try {
    // Fixed callbacks: the page cannot send the user anywhere else. The state
    // cookie that ties 42's answer to this browser goes back with nextCookies().
    const { url } = await auth.api.linkSocialAccount({
      body: {
        provider: "intra42",
        callbackURL: "/settings/profile",
        errorCallbackURL: "/settings/profile",
      },
      headers: request.headers,
    });
    return Response.json({ url });
  } catch (error) {
    console.error("Link 42 failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }
});
