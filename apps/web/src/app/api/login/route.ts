import { signInSchema, toApiErrors } from "@juno/shared";
import { isAPIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import { checkLoginLimit } from "@/lib/api/password-rate-limit";
import { readJsonBody } from "@/lib/api/read-json-body";

// Log in (#38): validates the body and creates the session through Better Auth.
export async function POST(request: Request) {
  // The body must be JSON: 415 for another content type (login CSRF), 400 if it does not parse.
  const body = await readJsonBody(request);
  if (body instanceof Response) return body;

  // Validate again on the server with the shared schema.
  const result = signInSchema.safeParse(body);
  if (!result.success) {
    return Response.json(toApiErrors(result.error), { status: 400 });
  }
  const { email, password } = result.data;

  // 5 tries per minute per email (trim + lower case), counted before the
  // password is checked. auth.api.* skips Better Auth's own rate limit.
  const limited = checkLoginLimit(email);
  if (limited) return limited;

  try {
    // Headers let Better Auth store the IP and user agent in the session.
    await auth.api.signInEmail({ body: { email, password }, headers: request.headers });
  } catch (error) {
    // Same message for a wrong email and a wrong password.
    if (isAPIError(error) && error.body?.code === "INVALID_EMAIL_OR_PASSWORD") {
      return Response.json({ errors: { "_": "Invalid email or password" } }, { status: 401 });
    }
    console.error(error);
    return Response.json({ errors: { "_": "Unknown error" } }, { status: 500 });
  }

  return Response.json({}, { status: 200 });
}
