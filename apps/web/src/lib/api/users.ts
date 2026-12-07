import "server-only";
import type { UpdateProfileInput, UserProfile, ListItem, ListStatus, Paginated } from "@juno/shared";
import { prisma } from "@/lib/prisma";
import { getFriendRelationship } from "@/lib/api/friends";
import { toListItem, LIST_ITEM_SELECT } from "@/lib/api/list-items";

export async function getUserProfile(
  viewerId: string,
  username: string,
): Promise<UserProfile | null> {
  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      name: true,
      image: true,
      bio: true,
      createdAt: true,
    },
  });

  if (!user || !user.username) {
    return null;
  }

  const isMe = viewerId === user.id;

  const [movies, ratings, friends, friendship] = await Promise.all([
    prisma.tracking.groupBy({
      by: ["status"],
      where: { userId: user.id },
      _count: true,
    }),
    prisma.titleRating.aggregate({
      where: { userId: user.id },
      _avg: { value: true },
    }),
    prisma.friendship.count({
      where: {
        status: "accepted",
        OR: [{ requesterId: user.id }, { addresseeId: user.id }],
      },
    }),
    isMe ? null : getFriendRelationship(viewerId, user.id),
  ]);

  const average = ratings._avg.value;

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    image: user.image,
    bio: user.bio,
    createdAt: user.createdAt.toISOString(),
    isMe,
    stats: {
      lists: {
        to_be_watched:
          movies.find((m) => m.status === "to_be_watched")?._count ?? 0,
        watching: movies.find((m) => m.status === "watching")?._count ?? 0,
        watched: movies.find((m) => m.status === "watched")?._count ?? 0,
        dropped: movies.find((m) => m.status === "dropped")?._count ?? 0,
      },
      friends,
      averageRating: average === null ? null : Math.round(average * 10) / 10,
    },
    friendship,
  };
}

const PAGE_SIZE = 20;

export async function getUserList(
  username: string,
  status: ListStatus,
  page: number,
): Promise<Paginated<ListItem> | null> {
  // 1. Who owns the list? null → the route answers 404.
  const user = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  if (!user) return null;

  // 2. How many movies in total, and this page's movies, in parallel.
  const where = { userId: user.id, status };
  const [total, rows] = await Promise.all([
    prisma.tracking.count({ where }),
    prisma.tracking.findMany({
      where,
      select: LIST_ITEM_SELECT,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  // 3. The OWNER's ratings of the movies on this page (one query, not one per movie).
  const ratings = await prisma.titleRating.findMany({
    where: { userId: user.id, titleId: { in: rows.map((row) => row.title.id) } },
    select: { titleId: true, value: true },
  });
  const ratingByTitle = new Map(ratings.map((r) => [r.titleId, r.value]));

  return {
    page,
    totalPages: Math.ceil(total / PAGE_SIZE),
    totalResults: total,
    results: rows.map((row) => toListItem(row, ratingByTitle.get(row.title.id) ?? null)),
  };
}

// What updateUserProfile answers: the new profile, or "the username is taken".
export type UpdateProfileResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; reason: "username_taken" };

// PATCH /api/me/profile (#41). Only the fields in `input` change.
export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<UpdateProfileResult> {
  // The editable fields, one by one (#200): a field added to the schema later
  // (an image, an email...) is not saved until someone adds it here on purpose.
  // Prisma leaves a field that is undefined (not sent) as it is.
  const { name, username: newUsername, bio } = input;
  let username: string | null;
  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { name, username: newUsername, bio },
      select: { username: true },
    });
    username = user.username;
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "username_taken" };
    throw error;
  }

  const profile = username ? await getUserProfile(userId, username) : null;
  if (!profile) throw new Error("Updated user has no profile");
  return { ok: true, profile };
}

// Prisma's P2002: a @unique column (here, username) already has this value.
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}
