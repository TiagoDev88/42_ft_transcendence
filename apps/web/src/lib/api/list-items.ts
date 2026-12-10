import "server-only";
import type { AllLists, ListItem, ListStatus, Paginated, RatingValue } from "@juno/shared";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { listOrder, listWhere, type ListSearch } from "./list-search";

// The columns a list page needs. Shared with GET /api/me/lists/{status} (#158).
export const LIST_ITEM_SELECT = {
  status: true,
  watchedAt: true,
  updatedAt: true,
  title: {
    select: {
      id: true,            // to match the ratings, not sent to the browser
      tmdbId: true,
      title: true,
      posterPath: true,
      backdropPath: true,
      releaseDate: true,
      runtimeMinutes: true,
      genres: { select: { genre: { select: { tmdbId: true } } } },
    },
  },
} as const;

// The type of one row that Prisma returns with this select.
export type ListItemRow = Prisma.TrackingGetPayload<{ select: typeof LIST_ITEM_SELECT }>;

export function toListItem(row: ListItemRow, rating: number | null): ListItem {
  return {
    tmdbId: row.title.tmdbId,
    title: row.title.title,
    posterPath: row.title.posterPath,
    backdropPath: row.title.backdropPath,
    // Date → "YYYY-MM-DD" (the first 10 characters of the ISO string)
    releaseDate: row.title.releaseDate ? row.title.releaseDate.toISOString().slice(0, 10) : null,
    genreIds: row.title.genres.map((g) => g.genre.tmdbId),
    runtimeMinutes: row.title.runtimeMinutes,
    status: row.status,
    watchedAt: row.watchedAt ? row.watchedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    myRating: rating as RatingValue | null,
  };
}

export const LIST_PAGE_SIZE = 20;

// Last change first; the id breaks ties, so pages never repeat or skip a movie.
const LIST_ORDER: Prisma.TrackingOrderByWithRelationInput[] = [{ updatedAt: "desc" }, { id: "desc" }];

// The list OWNER's ratings of these rows, in one query (not one per movie).
async function withOwnerRatings(userId: string, rows: ListItemRow[]): Promise<ListItem[]> {
  const ratings = await prisma.titleRating.findMany({
    where: { userId, titleId: { in: rows.map((row) => row.title.id) } },
    select: { titleId: true, value: true },
  });
  const ratingByTitle = new Map(ratings.map((r) => [r.titleId, r.value]));
  return rows.map((row) => toListItem(row, ratingByTitle.get(row.title.id) ?? null));
}

/**
 * One page of one user's list, 20 per page. Used by my own lists
 * (GET /api/me/lists/{status}, #206), another user's profile
 * (GET /api/users/{username}/lists/{status}, #43) and the Public API
 * (GET /api/lists/{status}, #47). The caller decides whose list: `userId`
 * never comes from the request.
 * @param search - Text, genre and order (#219); left out, the whole list, last
 * change first. The totals count only the movies that match.
 */
export async function getListPage(
  userId: string,
  status: ListStatus,
  page: number,
  search: ListSearch = {},
): Promise<Paginated<ListItem>> {
  // How many movies in total, and this page's movies, in parallel.
  const where = listWhere(userId, status, search);
  const [total, rows] = await Promise.all([
    prisma.tracking.count({ where }),
    prisma.tracking.findMany({
      where,
      select: LIST_ITEM_SELECT,
      orderBy: listOrder(search.sort),
      skip: (page - 1) * LIST_PAGE_SIZE,
      take: LIST_PAGE_SIZE,
    }),
  ]);

  return {
    page,
    totalPages: Math.ceil(total / LIST_PAGE_SIZE),
    totalResults: total,
    results: await withOwnerRatings(userId, rows),
  };
}

/**
 * Every movie of the four lists, grouped by status, last change first
 * (GET /api/lists, auth D-3). Two queries, whatever the size of the lists.
 */
export async function getAllLists(userId: string): Promise<AllLists> {
  const rows = await prisma.tracking.findMany({
    where: { userId },
    select: LIST_ITEM_SELECT,
    orderBy: LIST_ORDER,
  });

  const lists: AllLists["lists"] = { to_be_watched: [], watching: [], watched: [], dropped: [] };
  // The rows are already in order, so each list keeps it.
  for (const item of await withOwnerRatings(userId, rows)) lists[item.status].push(item);
  return { lists };
}
