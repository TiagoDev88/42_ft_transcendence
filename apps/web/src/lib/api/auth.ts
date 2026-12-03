import { FORM_ERROR_KEY, type SignInInput, type SignUpInput } from "@juno/shared";

import { MOCK_DELAY_MS, mockAccounts } from "@/mocks/auth";

// Log in, sign up and log out, as the screens need them. Errors use the team
// format (auth D-2): one message per field, "_" for errors with no field.
//
// Sign up calls the real route (#37). TODO(#38): log in and log out through
// Better Auth too; map its error codes here to the same format, so the forms
// do not change.

export type AuthResult = { ok: true } | { ok: false; errors: Record<string, string> };

const wait = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

// POST /api/register (#37): 201 creates the account and logs the user in;
// 400 and 409 come back with the message under the field.
export async function signUp(input: SignUpInput): Promise<AuthResult> {
  try {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (response.ok) return { ok: true };
    const body = (await response.json().catch(() => null)) as { errors?: Record<string, string> } | null;
    return { ok: false, errors: body?.errors ?? { [FORM_ERROR_KEY]: "Something went wrong" } };
  } catch {
    // No answer at all: offline, or the server is down.
    return { ok: false, errors: { [FORM_ERROR_KEY]: "Could not reach JUNO. Check your connection." } };
  }
}

export async function signIn(input: SignInInput): Promise<AuthResult> {
  await wait();
  const account = mockAccounts.find(
    (a) => a.email === input.email.toLowerCase() && a.password === input.password,
  );
  // Never say which of the two is wrong (screens.md, Login).
  return account ? { ok: true } : { ok: false, errors: { [FORM_ERROR_KEY]: "Invalid email or password" } };
}

export async function signOut(): Promise<AuthResult> {
  await wait();
  return { ok: true };
}

// Where to go after logging in. Only a path on our own site, so a link like
// /login?next=https://evil.example cannot send the user elsewhere.
export function safeNextPath(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}
