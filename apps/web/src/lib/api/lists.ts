import "server-only";
import type { ListItem, ListsOverview, ListStatus, Paginated } from "@juno/shared";

import { getListPage, LIST_ITEM_SELECT, toListItem } from "@/lib/api/list-items";
import { getSessionUser } from "@/lib/api/session";
import { prisma } from "@/lib/prisma";
import type { ListFilters } from "@/lib/lists";
import { getListsOverview } from "@/lib/services/lists";

// My lists and my ratings, read on the server through the same services as
// GET /api/me/lists and GET /api/me/lists/{status} (#206, #217,
// docs/api/web_routes.md "My lists"). Our database only: they work when TMDB
// is down. The buttons that change them are in list-actions.ts (browser).

export { LIST_PAGE_SIZE } from "@/lib/api/list-items";

async function meId(): Promise<string> {
  const me = await getSessionUser();
  if (!me) throw new Error("No session");
  return me.id;
}

// How many movies each list has (sidebar, tabs of /lists, my profile).
export async function getListCounts(userId: string): Promise<Record<ListStatus, number>> {
  const groups = await prisma.tracking.groupBy({ by: ["status"], where: { userId }, _count: true });
  const counts: Record<ListStatus, number> = { watching: 0, to_be_watched: 0, watched: 0, dropped: 0 };
  for (const group of groups) counts[group.status] = group._count;
  return counts;
}

// One of my lists, 20 per page (#92), with the search of #96: text in the
// title, one genre and the order (last change first by default).
export async function getMyList(status: ListStatus, page: number, filters?: ListFilters): Promise<Paginated<ListItem>> {
  return getListPage(await meId(), status, page, {
    q: filters?.q || undefined,
    genre: filters?.genre ?? undefined,
    sort: filters?.sort,
  });
}

// The home page (#80): the latest movies of each list, the counts, and my stats.
export type Overview = ListsOverview & {
  minutesWatched: number;
  // 1 to 5, one decimal. null when I have rated nothing.
  averageRating: number | null;
  ratingsCount: number;
  // My last 3 ratings, most recent first.
  recentRatings: ListItem[];
};

export async function getOverview(): Promise<Overview> {
  const userId = await meId();
  const [overview, watched, ratings, lastRated] = await Promise.all([
    getListsOverview(userId),
    // Time watched: the runtimes of the movies in Watched.
    prisma.tracking.findMany({
      where: { userId, status: "watched" },
      select: { title: { select: { runtimeMinutes: true } } },
    }),
    prisma.titleRating.aggregate({ where: { userId }, _avg: { value: true }, _count: true }),
    prisma.titleRating.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 3,
      select: { titleId: true, value: true },
    }),
  ]);

  // The last 3 rated movies as list items (a rated movie is always in a list).
  const rows = await prisma.tracking.findMany({
    where: { userId, titleId: { in: lastRated.map((r) => r.titleId) } },
    select: LIST_ITEM_SELECT,
  });
  const rowByTitle = new Map(rows.map((row) => [row.title.id, row]));
  const recentRatings = lastRated.flatMap((r) => {
    const row = rowByTitle.get(r.titleId);
    return row ? [toListItem(row, r.value)] : [];
  });

  const average = ratings._avg.value;
  return {
    ...overview,
    minutesWatched: watched.reduce((total, t) => total + (t.title.runtimeMinutes ?? 0), 0),
    averageRating: average === null ? null : Math.round(average * 10) / 10,
    ratingsCount: ratings._count,
    recentRatings,
  };
}
