import "server-only";
import type { UserProfile } from "@juno/shared";
import { prisma } from "@/lib/prisma";
import { getFriendIds, getFriendRelationship } from "@/lib/api/friends";

export async function getUserProfile(
  viewerId: string,
  username: string,
): Promise<UserProfile | null> {
  // 1. procurar o utilizador pelo username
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

  // 2. se não existir, devolver null
  if (!user || !user.username) { // MUDOU: também recusa username null
    return null;
  }

  const isMe = viewerId === user.id; // MUDOU: calculado uma vez e reutilizado

  // 3. contar os filmes de cada lista
  const movies = await prisma.tracking.groupBy({
    by: ["status"],
    where: { userId: user.id },
    _count: true,
  });

  // 4. calcular a média das notas
  const ratings = await prisma.titleRating.aggregate({ // MUDOU: titleRating
    where: { userId: user.id },
    _avg: { value: true },
  });
  const average = ratings._avg.value;

  // 5. contar os amigos
  const friendIds = await getFriendIds(user.id);

  // 6. friendship: null no meu próprio perfil
  const friendship = isMe // MUDOU: não chama a função no próprio perfil
    ? null
    : await getFriendRelationship(viewerId, user.id);

  // 7. montar e devolver o objeto UserProfile
  return {
    id: user.id,
    username: user.username, // agora o TypeScript sabe que é string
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
      friends: friendIds.length,
      // MUDOU: arredonda a 1 casa decimal, e mantém null se não há notas
      averageRating: average === null ? null : Math.round(average * 10) / 10,
    },
    friendship,
  };
}
