import "server-only";
import type { UserProfile } from "@juno/shared";
import { prisma } from "@/lib/prisma";
import { getFriendRelationship } from "@/lib/api/friends";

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
