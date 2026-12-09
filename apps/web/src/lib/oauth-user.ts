import { randomInt } from "node:crypto";
import { updateProfileSchema, usernameSchema } from "@juno/shared";

// Fields for a user created by an OAuth login (#126, auth D-5).
//
// Sign up (POST /api/register) always sends a username, checked by Zod. An
// OAuth login (42 or Google) creates the user inside Better Auth's callback,
// with no username, so the user.create hook in lib/auth.ts picks one here.

const USERNAME_MIN = 3;
const USERNAME_MAX = 20;
const SUFFIX_DIGITS = 4;
const MAX_TRIES = 10;

// "Tiago.Monteiro-42@student.42lisboa.com" -> "tiago_monteiro_42".
// A 42 email is "<login>@student.42<campus>...", so a 42 user keeps their login.
// Only a-z, 0-9 and _ (usernameSchema); anything else becomes "_".
export function usernameBase(email: string): string {
  const local = email.split("@")[0] ?? "";
  let base = local
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, USERNAME_MAX);
  if (base.length < USERNAME_MIN) base = `user${base}`.slice(0, USERNAME_MAX);
  return base;
}

// The base itself when it is free, otherwise base + "_" + 4 random digits,
// cut so the whole name still fits in 20 characters. isTaken asks the database.
// Returns null after MAX_TRIES taken names (the login then fails and can be retried).
export async function pickFreeUsername(
  base: string,
  isTaken: (username: string) => Promise<boolean>,
): Promise<string | null> {
  if (!(await isTaken(base))) return base;
  const stem = base.slice(0, USERNAME_MAX - SUFFIX_DIGITS - 1);
  for (let i = 0; i < MAX_TRIES; i++) {
    const digits = String(randomInt(10 ** SUFFIX_DIGITS)).padStart(SUFFIX_DIGITS, "0");
    const candidate = `${stem}_${digits}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  return null;
}

// The name shown on the profile. The provider's name must follow the same rules
// as PATCH /api/me/profile (1 to 50 visible characters, no control or bidi
// characters, #200); otherwise the username is used. The user can change it later.
const nameSchema = updateProfileSchema.shape.name.unwrap();

export function oauthDisplayName(name: unknown, username: string): string {
  if (typeof name !== "string") return username;
  const parsed = nameSchema.safeParse(name);
  return parsed.success ? parsed.data : username;
}

// Sanity check used by the hook: the generated name follows the sign-up rule.
export function isValidUsername(username: string): boolean {
  return usernameSchema.safeParse(username).success;
}
