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

/** Body of PATCH /api/me/profile (#41). Every field is optional. */
export const updateProfileSchema = z.object({
  name: z.string().trim()
    .min(1, { error: "Between 1 and 50 characters" })
    .max(50, { error: "Between 1 and 50 characters" })
    .optional(),
  username: usernameSchema.optional(),
  bio: z.string().trim()
    .max(160, { error: "At most 160 characters" })
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
