import * as z from "zod";

// Validation rules shared by the forms (frontend) and the route handlers (backend).
// Rules and messages follow docs/api/profile_routes.md and auth D-2.

const USERNAME_RULE = "3 to 20 characters: a-z, 0-9 and _";
const PASSWORD_MAX = 128; // Same as Better Auth's maxPasswordLength (#37)

/** Public, unique handle used in URLs (/users/[username]). Reused by Edit profile (#41). */
export const usernameSchema = z
  .string()
  .min(3, { error: USERNAME_RULE })
  .max(20, { error: USERNAME_RULE })
  .regex(/^[a-z0-9_]+$/, { error: USERNAME_RULE });

const emailSchema = z
  .email({ error: "Enter a valid email" })
  .max(100, { error: "At most 100 characters" });

// Sign up: strength rules for a new password. Spaces are allowed (a passphrase),
// but not a password made only of them: it looks like an empty field.
const newPasswordSchema = z
  .string()
  .min(8, { error: "At least 8 characters" })
  .max(PASSWORD_MAX, { error: `At most ${PASSWORD_MAX} characters` })
  .regex(/\S/, { error: "Use at least one character that is not a space" });

// Sign in: only checks the password is not empty. The strength rules are for
// creating a password, so a rule change never locks out existing users.
const signInPasswordSchema = z
  .string()
  .min(1, { error: "Enter your password" })
  .max(PASSWORD_MAX, { error: `At most ${PASSWORD_MAX} characters` });

/** Body the server receives on sign up. */
export const signUpSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

/** Sign up form: the same fields plus confirmPassword, which never leaves the browser. */
export const signUpFormSchema = signUpSchema
  .extend({ confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords don't match",
    path: ["confirmPassword"],
  });

/** Body of sign in: email and password. */
export const signInSchema = z.object({
  email: emailSchema,
  password: signInPasswordSchema,
});

/** Body the server receives on change password (#173). */
export const changePasswordSchema = z.object({
  currentPassword: signInPasswordSchema, // Only checked against the stored hash, like login
  newPassword: newPasswordSchema, // Same rules as sign up
});

/** Change password form: the same fields plus confirmPassword, which never leaves the browser. */
export const changePasswordFormSchema = changePasswordSchema
  .extend({ confirmPassword: z.string() })
  .refine((data) => data.newPassword === data.confirmPassword, {
    error: "Passwords don't match",
    path: ["confirmPassword"],
  });

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignUpFormInput = z.infer<typeof signUpFormSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ChangePasswordFormInput = z.infer<typeof changePasswordFormSchema>;

/** Returns `next` if it is a path of our own site, otherwise "/". Used after log in (#39). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return "/";
  // Fake origin, only for the comparison below: new URL() needs a full
  // address. ".invalid" never exists, so no other site can match it.
  const base = "http://juno.invalid";
  try {
    const url = new URL(next, base);
    return url.origin === base ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}
