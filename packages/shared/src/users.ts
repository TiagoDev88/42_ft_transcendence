import type { FriendRelationship } from "./friends.js";
import type { ListStatus } from "./lists.js";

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
