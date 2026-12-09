import type { FriendRelationship } from "./friends.js";
import type { ListStatus } from "./lists.js";
import * as z from "zod";
import { usernameSchema } from "./auth.js";

/** `GET /api/users/{username}`. Contract: docs/api/profile_routes.md (#43). */
export type UserProfile = {
  id: string;
  username: string;
  name: string;
  image: string | null;
  bio: string | null;
  createdAt: string;
  isMe: boolean;
  stats: {
    /** Movies in each list; all four keys, 0 when a list is empty. */
    lists: Record<ListStatus, number>;
    friends: number;
    averageRating: number | null;
  };
  friendship: FriendRelationship | null;
};

/**
 * `PUT` and `DELETE /api/me/avatar` (#42). Contract: docs/api/profile_routes.md.
 * `image` is the new path (`/avatars/<uuid>.<ext>`), or `null` after DELETE:
 * the frontend then shows the default avatar (initials).
 */
export type AvatarResponse = {
  image: string | null;
};

// Characters that a name or a bio can never have (#200):
// - control characters (\p{Cc}): line breaks, tabs, NUL... The bio allows "\n".
// - bidi controls U+202A-202E and U+2066-2069: they change the order in which
//   the text after them is shown, so "a\u202Egnp.exe" is shown as "aexe.png".
// - lone surrogates (\p{Cs}): half of an emoji, not real text.
// Other invisible characters (\p{Cf}) are allowed inside the text: the zero
// width joiner (U+200D) joins emoji such as 👩\u200D💻, and that must keep working.
const NAME_FORBIDDEN = /[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069]/u;
const BIO_FORBIDDEN = /(?!\n)[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069]/u;

// A visible character: a letter, digit, punctuation mark or symbol (emoji are
// symbols). Characters drawn as nothing (U+200B, U+3164, U+2800...) do not count.
const VISIBLE = /(?![\p{Default_Ignorable_Code_Point}\u2800])[\p{L}\p{N}\p{P}\p{S}]/u;

const NAME_LENGTH = "Between 1 and 50 characters";
const HIDDEN_CHARACTERS = "Remove hidden or control characters";

/** Body of PATCH /api/me/profile (#41). Every field is optional. */
export const updateProfileSchema = z.object({
  name: z.string().trim()
    .min(1, { error: NAME_LENGTH })
    .max(50, { error: NAME_LENGTH })
    .refine((v) => !NAME_FORBIDDEN.test(v), { error: HIDDEN_CHARACTERS })
    .regex(VISIBLE, { error: "Use at least one visible character" })
    .optional(),
  username: usernameSchema.optional(),
  bio: z.string().trim()
    .max(160, { error: "At most 160 characters" })
    .refine((v) => !BIO_FORBIDDEN.test(v), { error: HIDDEN_CHARACTERS })
    .nullable()
    .optional()
    // A bio with nothing visible (empty, only spaces or line breaks, only
    // invisible characters) is stored as null: the profile shows no bio.
    .transform((v) => (v === "" || (v && !VISIBLE.test(v)) ? null : v)),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
