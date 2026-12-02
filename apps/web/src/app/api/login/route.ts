import { signInSchema, toApiErrors } from "@juno/shared";
import { isAPIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Log in (#38): validates the body and creates the session through Better Auth.
export async function POST(request: Request) {
  // A body that is not JSON: 400.
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ errors: { "_": "Invalid JSON" } }, { status: 400 });
  }

  // Validate again on the server with the shared schema.
  const result = signInSchema.safeParse(body);
  if (!result.success) {
    return Response.json(toApiErrors(result.error), { status: 400 });
  }
  const { email, password } = result.data;

  // Privacy Policy (#165): Better Auth does not delete expired sessions on its own.
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });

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
