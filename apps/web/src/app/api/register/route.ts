import { signUpSchema, toApiErrors } from "@juno/shared";
import { isAPIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/api/read-json-body";

// Sign up (#37): validates the body, creates the account through Better Auth
// and logs the user in. Errors use the format of auth D-2.
export async function POST(request: Request) {
  // The body must be JSON: 415 for another content type (login CSRF), 400 if it does not parse.
  const body = await readJsonBody(request);
  if (body instanceof Response) return body;

  // The backend never trusts the form: validate again with the shared schema.
  const result = signUpSchema.safeParse(body);
  if (!result.success) {
    return Response.json(toApiErrors(result.error), { status: 400 });
  }
  const { username, email, password } = result.data;

  try {
    // Better Auth hashes and salts the password (scrypt) and creates the session.
    // name = username: Better Auth requires a name; the user changes it in Edit profile.
    await auth.api.signUpEmail({
      body: { email, password, username, name: username },
      headers: request.headers,
    });
  } catch (error) {
    // Better Auth answers with its own error codes: map them to 409 under the field.
    if (isAPIError(error)) {
      const code = error.body?.code;
      if (code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
        return Response.json({ errors: { email: "Email already in use" } }, { status: 409 });
      } else if (code === "USERNAME_IS_ALREADY_TAKEN") {
        return Response.json({ errors: { username: "Username already taken" } }, { status: 409 });
      } else if (code === "FAILED_TO_CREATE_USER") {
        // Sign ups at the same moment all pass Better Auth's "already exists" check,
        // then the unique keys refuse all but one: find which field is taken.
        const conflict = await findConflict(email, username);
        if (conflict) return Response.json({ errors: conflict }, { status: 409 });
      }
    }
    // Anything else: log it here, but never send internal details to the browser.
    console.error(error);
    return Response.json({ errors: { "_": "Unknown error" } }, { status: 500 });
  }

  // Account created; nextCookies already set the session cookie.
  return Response.json({}, { status: 201 });
}

/** The sign up field that another account already has, as a D-2 error, or null. */
async function findConflict(email: string, username: string): Promise<Record<string, string> | null> {
  // Better Auth stores emails in lower case.
  const sameEmail = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true } });
  if (sameEmail) return { email: "Email already in use" };
  const sameUsername = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  if (sameUsername) return { username: "Username already taken" };
  return null;
}
