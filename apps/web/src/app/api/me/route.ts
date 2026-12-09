import { getCookies } from "better-auth/cookies";
import { NextResponse } from "next/server";

import { deleteUserWithImage } from "@/lib/api/avatar";
import { withUser } from "@/lib/api/require-user";
import { auth } from "@/lib/auth";
import { deleteAvatarFile } from "@/lib/avatar-files";

// Delete my account (#167, docs/api/profile_routes.md, "Delete account").
//
// Deleting the User row is enough: the database deletes the rest
// (onDelete: Cascade): sessions, accounts, lists, ratings, API keys,
// friendships and messages (docs/database/er_diagram_mvp.md, "Deleting a user").
// Because the Session rows are gone, the old cookie no longer works anywhere.
//
// Our own route handler, not Better Auth's deleteUser, so lib/auth.ts does not change.
//
// CSRF: the route has no body and only answers to DELETE. An HTML form cannot
// send DELETE, and a fetch from another site needs a CORS preflight that we never
// allow. The session cookie is also sameSite=lax, so the browser does not send it
// with requests started by another site.
export const DELETE = withUser(async (_request, user) => {
  try {
    // If the user is already gone (two clicks at once), there is nothing to
    // delete and the answer is still 204, not an error.
    const result = await deleteUserWithImage(user.id);
    // The avatar file is not in the database (#42): delete it after the commit,
    // so a failed delete never leaves an account without its avatar.
    if (result.found) await deleteAvatarFile(result.previous);
  } catch (error) {
    console.error("Delete account failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }

  // 204: success, no body. Then clear the cookies, as Better Auth's sign-out does.
  const response = new NextResponse(null, { status: 204 });
  clearSessionCookies(response);
  return response;
});

// Better Auth's cookie names and attributes, from our own config (auth.options).
// With useSecureCookies the names start with "__Secure-", for example
// "__Secure-better-auth.session_token". A cookie is deleted by sending it again,
// with the same name, path and domain, empty and with Max-Age=0.
function clearSessionCookies(response: NextResponse) {
  const cookies = getCookies(auth.options);
  for (const cookie of [cookies.sessionToken, cookies.sessionData, cookies.dontRememberToken]) {
    response.cookies.set(cookie.name, "", {
      path: cookie.attributes.path,
      domain: cookie.attributes.domain,
      secure: cookie.attributes.secure,
      httpOnly: cookie.attributes.httpOnly,
      // Better Auth's type also allows "Lax", "Strict" and "None", but Next.js
      // only takes lowercase, so the value is lowered. It is still Better Auth's.
      sameSite: cookie.attributes.sameSite.toLowerCase() as Lowercase<typeof cookie.attributes.sameSite>,
      maxAge: 0,
    });
  }
}
