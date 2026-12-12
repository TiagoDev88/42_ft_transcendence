import "server-only";
import type { ListItem, ListStatus, Paginated, UserProfile } from "@juno/shared";
import { cache } from "react";

import { getUserList as getUserListPage, getUserProfile } from "@/lib/api/users";

export type { UserProfile } from "@juno/shared";

// A profile page (#97), read on the server through the same functions as
// GET /api/users/{username} and GET /api/users/{username}/lists/{status}
// (#43, docs/api/profile_routes.md): the user, their list counts, average
// rating and friends, and our friendship (null on my own profile).

// null when no user has this username (the page answers 404).
// cache: the page and its <title> ask once per request.
export const getProfile = cache((username: string, meId: string): Promise<UserProfile | null> =>
  getUserProfile(meId, username),
);

// One of the user's lists, 20 per page, last change first. myRating is the
// list owner's rating, not mine.
export async function getUserList(
  profile: UserProfile,
  status: ListStatus,
  page: number,
): Promise<Paginated<ListItem>> {
  return (
    (await getUserListPage(profile.username, status, page)) ?? { page, totalPages: 0, totalResults: 0, results: [] }
  );
}
