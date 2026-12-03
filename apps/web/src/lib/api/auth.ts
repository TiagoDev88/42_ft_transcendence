import {
  FORM_ERROR_KEY,
  type SignInInput,
  type SignUpInput,
} from "@juno/shared";

// Log in, sign up and log out, as the screens need them. Errors use the team
// format (auth D-2): one message per field, "_" for errors with no field.
// The routes are Tiago's (#175, #177); docs/auth/protecting_routes.md (#178).

export type AuthResult =
  { ok: true } | { ok: false; errors: Record<string, string> };

const OFFLINE = {
  [FORM_ERROR_KEY]: "Could not reach JUNO. Check your connection.",
};
const UNKNOWN = { [FORM_ERROR_KEY]: "Something went wrong" };

// POST with a JSON body. The routes refuse other content types (415), so
// another site cannot post a form to them (login CSRF).
async function post(url: string, body: unknown): Promise<AuthResult> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return { ok: true };
    const data = (await response.json().catch(() => null)) as {
      errors?: Record<string, string>;
    } | null;
    return { ok: false, errors: data?.errors ?? UNKNOWN };
  } catch {
    // No answer at all: offline, or the server is down.
    return { ok: false, errors: OFFLINE };
  }
}

// POST /api/register (#175): 201 creates the account and logs the user in;
// 400 and 409 come back with the message under the field.
export function signUp(input: SignUpInput): Promise<AuthResult> {
  return post("/api/register", input);
}

// POST /api/login (#177): 200 creates the session. A wrong email or password
// is 401 with the same message for both, "Invalid email or password".
export function signIn(input: SignInInput): Promise<AuthResult> {
  return post("/api/login", input);
}

// Better Auth's own route: deletes the session and its cookie.
export function signOut(): Promise<AuthResult> {
  return post("/api/auth/sign-out", {});
}
