import "server-only";
import { listStatusSchema, type ListItem, type ListStatus, type ListsOverview } from "@juno/shared";
import type { Prisma } from "@/generated/prisma/client";
import { LIST_ITEM_SELECT, toListItem, type ListItemRow } from "@/lib/api/list-items";
import { listOrder } from "@/lib/api/list-search";
import { prisma } from "@/lib/prisma";
import { cachedGetMovie } from "@/lib/tmdb-api/cached";
import { clearFriendActivity } from "@/lib/notifications/triggers";
import { notifyFriends } from "./activity";
import { listActivity } from "./activity-payload";
import { upsertLocalTitle } from "./local-title";
import { withRetry } from "./retry";

// The list service (#206, docs/api/web_routes.md "My lists"). Receives a
// `userId`, so the website routes (session) and the Public API (#48) share it.
// A movie is in one list at most (unique `userId` + `titleId`): adding a movie
// that is in another list moves it. Rule B (rating only after watching): moving
// a movie to `to_be_watched`, or removing it, also deletes my rating, in the
// same transaction (`Tracking` and `TitleRating` have no foreign key between
// them). The writes are Serializable transactions with new attempts
// (retry.ts), so two requests at the same moment never leave a duplicate or an
// orphan rating (#27).
// TMDB is called only to store a movie the first time it enters a list.
// After a saved add or move (not when nothing changed, not after a removal),
// the user's friends get `activity:new` (#208), outside the transaction.
// The overview repeats the ratings query of Tiago's `getListPage`
// (lib/api/list-items.ts) on purpose, not to touch his file while his PR is
// open: unifying them is listed as an improvement.

/** The four lists, in the contract's order. */
const LIST_STATUSES = listStatusSchema.options;

/** How many movies of each list the overview shows (web_routes.md). */
const OVERVIEW_SIZE = 12;

/** The list item columns plus the row id, which the live feed event needs (#208). */
const TRACKING_SELECT = { ...LIST_ITEM_SELECT, id: true } as const;

/** One `Tracking` row read with {@link TRACKING_SELECT}. */
type TrackingRow = Prisma.TrackingGetPayload<{ select: typeof TRACKING_SELECT }>;

/**
 * What adding a movie to a list did:
 * - `created`: the movie was in none of my lists → 201.
 * - `updated`: it was moved from another list, or marked watched again → 200.
 * - `unchanged`: it was already in this list → 200.
 */
export type ListChange = "created" | "updated" | "unchanged";

/** An error from the list service. Routes read `kind` to choose the HTTP answer. */
export class ListError extends Error {
  /** `not_in_list`: the movie is not in this list (maybe in another one) → 404. */
  constructor(readonly kind: "not_in_list") {
    super(`List request failed: ${kind}`);
    this.name = "ListError";
  }
}

/**
 * The summary of my lists: the latest movies of each one and how many each has.
 * @param userId - The owner of the lists.
 * @returns Up to 12 movies per list, last change first, and the count of
 * every list; the four keys are always present.
 */
export async function getListsOverview(userId: string): Promise<ListsOverview> {
  const [rowsByStatus, groups] = await Promise.all([
    Promise.all(
      LIST_STATUSES.map((status) =>
        prisma.tracking.findMany({
          where: { userId, status },
          select: LIST_ITEM_SELECT,
          orderBy: listOrder(),
          take: OVERVIEW_SIZE,
        }),
      ),
    ),
    prisma.tracking.groupBy({ by: ["status"], where: { userId }, _count: true }),
  ]);

  const ratings = await myRatings(userId, rowsByStatus.flat());
  const lists: ListsOverview["lists"] = { to_be_watched: [], watching: [], watched: [], dropped: [] };
  const counts: ListsOverview["counts"] = { to_be_watched: 0, watching: 0, watched: 0, dropped: 0 };
  LIST_STATUSES.forEach((status, index) => {
    lists[status] = rowsByStatus[index].map((row) =>
      toListItem(row, ratings.get(row.title.id) ?? null),
    );
  });
  for (const group of groups) {
    counts[group.status] = group._count;
  }
  return { lists, counts };
}

/**
 * Puts a movie in one of my lists, or moves it there from another list.
 * @param userId - The owner of the lists.
 * @param status - The list, already validated.
 * @param tmdbId - TMDB's movie id, already validated.
 * @returns The movie as a list item, and what changed (for 201 or 200).
 * @throws {@link TmdbError} when the movie is not stored yet and TMDB fails.
 */
export async function addToList(
  userId: string,
  status: ListStatus,
  tmdbId: number,
): Promise<{ item: ListItem; change: ListChange }> {
  const titleId = await localTitleId(tmdbId);

  const { row, item, change } = await withRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const { row, change } = await writeTracking(tx, userId, titleId, status);
        if (status === "to_be_watched") {
          await tx.titleRating.deleteMany({ where: { userId, titleId } });
        }
        const rating = await tx.titleRating.findUnique({
          where: { userId_titleId: { userId, titleId } },
          select: { value: true },
        });
        return { row, item: toListItem(row, rating?.value ?? null), change };
      },
      { isolationLevel: "Serializable" },
    ),
  );

  if (change !== "unchanged") {
    const movie = { tmdbId: row.title.tmdbId, title: row.title.title, posterPath: row.title.posterPath };
    await notifyFriends(userId, (actor) => listActivity(actor, movie, row, status));
  }
  return { item, change };
}

/**
 * Removes a movie from one of my lists, and my rating of it.
 * @param userId - The owner of the lists.
 * @param status - The list the movie should be in, already validated.
 * @param tmdbId - TMDB's movie id, already validated.
 * @throws {@link ListError} `not_in_list` when the movie is not in this list;
 * nothing is removed, even if it is in another list.
 */
export async function removeFromList(
  userId: string,
  status: ListStatus,
  tmdbId: number,
): Promise<void> {
  await withRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const existing = await tx.tracking.findFirst({
          where: { userId, status, title: { tmdbId } },
          select: { id: true, titleId: true },
        });
        if (!existing) {
          throw new ListError("not_in_list");
        }
        await tx.tracking.delete({ where: { id: existing.id } });
        await tx.titleRating.deleteMany({ where: { userId, titleId: existing.titleId } });
      },
      { isolationLevel: "Serializable" },
    ),
  );
  // My friends' notifications about this movie point to nothing now (#142).
  await clearFriendActivity(userId, tmdbId);
}

/**
 * Creates, keeps or moves my list entry of a movie, inside the caller's
 * transaction. `watchedAt` becomes now when the movie goes to `watched`, also
 * when it was already there (a re-watch); repeating another list changes nothing.
 */
async function writeTracking(
  tx: Prisma.TransactionClient,
  userId: string,
  titleId: number,
  status: ListStatus,
): Promise<{ row: TrackingRow; change: ListChange }> {
  const existing = await tx.tracking.findUnique({
    where: { userId_titleId: { userId, titleId } },
    select: { id: true, status: true },
  });
  const watchedNow = status === "watched" ? { watchedAt: new Date() } : {};

  if (!existing) {
    const row = await tx.tracking.create({
      data: { userId, titleId, status, ...watchedNow },
      select: TRACKING_SELECT,
    });
    return { row, change: "created" };
  }
  if (existing.status === status && status !== "watched") {
    const row = await tx.tracking.findUniqueOrThrow({
      where: { id: existing.id },
      select: TRACKING_SELECT,
    });
    return { row, change: "unchanged" };
  }
  const row = await tx.tracking.update({
    where: { id: existing.id },
    data: { status, ...watchedNow },
    select: TRACKING_SELECT,
  });
  return { row, change: "updated" };
}

/** The id of the movie's local copy; stores the movie from TMDB the first time. */
async function localTitleId(tmdbId: number): Promise<number> {
  const stored = await prisma.title.findUnique({ where: { tmdbId }, select: { id: true } });
  if (stored) {
    return stored.id;
  }
  const movie = await cachedGetMovie(tmdbId);
  return withRetry(() => upsertLocalTitle(movie));
}

/** My ratings of these rows' movies, in one query: titleId → value. */
async function myRatings(userId: string, rows: ListItemRow[]): Promise<Map<number, number>> {
  const ratings = await prisma.titleRating.findMany({
    where: { userId, titleId: { in: rows.map((row) => row.title.id) } },
    select: { titleId: true, value: true },
  });
  return new Map(ratings.map((rating) => [rating.titleId, rating.value]));
}
