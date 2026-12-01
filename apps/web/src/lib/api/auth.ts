import { FORM_ERROR_KEY, type SignInInput, type SignUpInput } from "@juno/shared";

import { MOCK_DELAY_MS, mockAccounts } from "@/mocks/auth";

// Log in, sign up and log out, as the screens need them. Errors use the team
// format (auth D-2): one message per field, "_" for errors with no field.
//
// TODO(#37, #38): call the Better Auth client instead of the mocks. Better
// Auth answers with its own error codes; map them here to the same format,
// so the forms do not change.

export type AuthResult = { ok: true } | { ok: false; errors: Record<string, string> };

const wait = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

export async function signUp(input: SignUpInput): Promise<AuthResult> {
  await wait();
  const errors: Record<string, string> = {};
  if (mockAccounts.some((a) => a.username === input.username)) errors.username = "Username already taken";
  if (mockAccounts.some((a) => a.email === input.email.toLowerCase())) errors.email = "Email already in use";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true };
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
