import { changePasswordFormSchema, usernameSchema, type ChangePasswordFormInput } from "@juno/shared";
import * as z from "zod";

// Edit profile rules, as in docs/api/profile_routes.md (Field rules).
// TODO(#41): use the shared schema (UpdateProfileInput) once it is in @juno/shared with the route.

export const BIO_MAX = 160;
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const profileFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Between 1 and 50 characters" })
    .max(50, { error: "Between 1 and 50 characters" }),
  username: usernameSchema,
  bio: z
    .string()
    .trim()
    .max(BIO_MAX, { error: `At most ${BIO_MAX} characters` }),
});

// The current password: same rule in Change password and Link 42 (#259).
const currentPasswordRule = z.string().min(1, { error: "Enter your password" });

// Change password: the shared schema, so the form and PUT /api/me/password
// apply the same rules (#173).
export const passwordFormSchema = changePasswordFormSchema;

export type ProfileFormInput = z.infer<typeof profileFormSchema>;
export type PasswordFormInput = ChangePasswordFormInput;

// Link 42 (#259): only the current password, checked again by POST /api/me/link-42.
export const link42FormSchema = z.object({ currentPassword: currentPasswordRule });
export type Link42FormInput = z.infer<typeof link42FormSchema>;

// The browser checks the file before sending it; the server checks it again,
// from its content (#42).
export function avatarError(file: File): string | null {
  if (!AVATAR_TYPES.includes(file.type) || file.size > AVATAR_MAX_BYTES) {
    return "Use a JPG, PNG or WebP image up to 2 MB";
  }
  return null;
}
