import { changePasswordSchema, toApiErrors } from "@juno/shared";
import { isAPIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import { checkCurrentPasswordLimit } from "@/lib/api/password-rate-limit";
import { readJsonBody } from "@/lib/api/read-json-body";
import { withUser } from "@/lib/api/require-user";
import { notifyAccount } from "@/lib/notifications/triggers";

// Change password (#173): checks the current password, saves the new one and
// logs out my other sessions. The session that made the change stays logged in.
// Contract: docs/api/profile_routes.md, "Change password".
export const PUT = withUser(async (request, user) => {
  // 5 tries of the current password per minute per user, shared with Link 42,
  // counted before it is checked: a stolen session cookie cannot guess it fast.
  // auth.api.* skips Better Auth's own rate limit.
  const limited = checkCurrentPasswordLimit(user.id);
  if (limited) return limited;

  // JSON only (415 / 400). auth.api.* skips Better Auth's Origin check, so this
  // is what stops a form on another site from calling the route (CSRF).
  const body = await readJsonBody(request);
  if (body instanceof Response) return body;

  // Validate on the server with the shared schema: 400 in the D-2 format.
  const result = changePasswordSchema.safeParse(body);
  if (!result.success) {
    return Response.json(toApiErrors(result.error), { status: 400 });
  }
  const { currentPassword, newPassword } = result.data;

  try {
    // The request headers carry the session cookie, so Better Auth knows whose
    // password it is. revokeOtherSessions deletes every session and creates a new
    // one for this browser; nextCookies() (in lib/auth.ts) sends its cookie back.
    await auth.api.changePassword({
      body: { currentPassword, newPassword, revokeOtherSessions: true },
      headers: request.headers,
    });
  } catch (error) {
    // Wrong current password: 400 under the field. Not 401, which on this route
    // means "no session" (the frontend sends the user to /login on 401).
    if (isAPIError(error) && error.body?.code === "INVALID_PASSWORD") {
      return Response.json(
        { errors: { currentPassword: "Current password is incorrect" } },
        { status: 400 },
      );
    }
    // A user who signs in only with 42 (#126) has no password to change.
    if (isAPIError(error) && error.body?.code === "CREDENTIAL_ACCOUNT_NOT_FOUND") {
      return Response.json(
        { errors: { "_": "This account signs in with 42 and has no password" } },
        { status: 400 },
      );
    }
    console.error("Change password failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }

  // A security trail in every session: a change I did not make shows here (#142).
  await notifyAccount(user.id, "password_changed");
  return new Response(null, { status: 204 });
});
