import "server-only";
import type { FriendRelationship, ListItem, ListStatus, Paginated } from "@juno/shared";
import { cache } from "react";

import { getListCounts, getMyList } from "@/lib/api/lists";
import { prisma } from "@/lib/prisma";
import { mockLibrary } from "@/mocks/library";

import { getFriendIds, getFriendRelationship } from "./friends";

// GET /api/users/{username} (docs/api/profile_routes.md, #109).
// TODO(#43): move this type to @juno/shared with the route.
export type UserProfile = {
  id: string;
  username: string;
  name: string;
  image: string | null;
  bio: string | null;
  createdAt: string;
  isMe: boolean;
  stats: {
    lists: Record<ListStatus, number>;
    friends: number;
    // 1 to 5, one decimal. null when the user has rated nothing.
    averageRating: number | null;
  };
  // null on my own profile.
  friendship: FriendRelationship | null;
};

const noLists: Record<ListStatus, number> = { watching: 0, to_be_watched: 0, watched: 0, dropped: 0 };

// The user, their friends and our friendship are real (database, #176).
// Lists and ratings are not stored yet: my profile shows the lists mock, the
// same as /lists, and other users show empty lists.
// TODO(#43): call GET /api/users/{username} instead.
// cache: the page and its <title> ask once per request.
export const getProfile = cache(async (username: string, meId: string): Promise<UserProfile | null> => {
  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true, username: true, name: true, image: true, bio: true, createdAt: true },
  });
  if (!user?.username) return null;

  const isMe = user.id === meId;
  const [friendIds, friendship, lists] = await Promise.all([
    getFriendIds(user.id),
    isMe ? null : getFriendRelationship(meId, user.id),
    isMe ? getListCounts() : noLists,
  ]);

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    image: user.image,
    bio: user.bio,
    createdAt: user.createdAt.toISOString(),
    isMe,
    stats: { lists, friends: friendIds.length, averageRating: isMe ? mockAverageRating() : null },
    friendship,
  };
});

function mockAverageRating(): number | null {
  const ratings = mockLibrary.flatMap((m) => (m.myRating === null ? [] : [m.myRating]));
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10;
}

// One of the user's lists, 20 per page, last change first. myRating is the
// list owner's rating, not mine.
// TODO(#43): call GET /api/users/{username}/lists/{status}?page= instead.
export async function getUserList(
  profile: UserProfile,
  status: ListStatus,
  page: number,
): Promise<Paginated<ListItem>> {
  if (profile.isMe) return getMyList(status, page);
  return { page, totalPages: 0, totalResults: 0, results: [] };
}
