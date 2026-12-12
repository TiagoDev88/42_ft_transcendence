import "server-only";
import type { Genre } from "@juno/shared";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { CatalogMovieDetails } from "@/lib/tmdb-api/normalize";

// The local copy of a TMDB movie: `Title` and its genres (#205, #206).
// Only movies that users put in a list or rate are stored (using_tmdb.md,
// section 1): the list and rating services create the copy with
// `upsertLocalTitle`; the movie page only refreshes an existing copy that is
// older than 30 days (ER diagram, "Product rules"). User data (lists, ratings)
// is never touched here.
// Concurrency: two users adding the same movie at once is safe. Both upserts
// match Prisma's conditions for a database upsert (INSERT ... ON CONFLICT),
// and the genre links skip duplicates. Two different movies that share genres
// are safe because every transaction locks the genres in the same order.

/** A stored copy older than this is refreshed when its movie page is opened. */
export const REFRESH_AFTER_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Creates the local copy of a movie, or updates it with fresh TMDB data, in
 * one transaction: the `Title` columns, its genres and `lastSyncedAt`.
 * @param movie - The movie from TMDB (`tmdbGetMovie` or `cachedGetMovie`).
 * @returns The id of the `Title` row, for the list and rating rows.
 */
export async function upsertLocalTitle(movie: CatalogMovieDetails): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const columns = titleColumns(movie);
    const title = await tx.title.upsert({
      where: { tmdbId: movie.tmdbId },
      create: { tmdbId: movie.tmdbId, ...columns },
      update: { ...columns, lastSyncedAt: new Date() },
      select: { id: true },
    });
    await replaceGenres(tx, title.id, movie.genres);
    return title.id;
  });
}

/**
 * Refreshes the local copy when it exists and is older than
 * {@link REFRESH_AFTER_DAYS}. A movie that is not stored stays not stored.
 * @param movie - The movie from TMDB, already fetched by the movie page.
 */
export async function refreshLocalTitleIfStale(movie: CatalogMovieDetails): Promise<void> {
  const stored = await prisma.title.findUnique({
    where: { tmdbId: movie.tmdbId },
    select: { lastSyncedAt: true },
  });
  if (!stored || !isStale(stored.lastSyncedAt)) {
    return;
  }
  await upsertLocalTitle(movie);
}

/** True when the copy was synced more than {@link REFRESH_AFTER_DAYS} ago. */
function isStale(lastSyncedAt: Date): boolean {
  return Date.now() - lastSyncedAt.getTime() > REFRESH_AFTER_DAYS * DAY_MS;
}

/** The `Title` columns copied from TMDB; `releaseDate` "YYYY-MM-DD" becomes a date. */
function titleColumns(movie: CatalogMovieDetails) {
  return {
    title: movie.title,
    posterPath: movie.posterPath,
    backdropPath: movie.backdropPath,
    releaseDate: movie.releaseDate ? new Date(movie.releaseDate) : null,
    runtimeMinutes: movie.runtimeMinutes,
  };
}

/**
 * The order in which a transaction must write its genres. Each write locks the
 * genre's row until the transaction ends: in TMDB's order, two movies could each
 * wait for a genre that the other one holds, and Postgres would cancel one of
 * them (a deadlock).
 * @param genres - The genres of one movie, in any order.
 * @returns A new array, sorted by TMDB id.
 */
export function genresInLockOrder(genres: Genre[]): Genre[] {
  return [...genres].sort((a, b) => a.id - b.id);
}

/** Upserts the movie's genres by their TMDB id and replaces the title's links. */
async function replaceGenres(
  tx: Prisma.TransactionClient,
  titleId: number,
  genres: Genre[],
): Promise<void> {
  const rows = await Promise.all(
    genresInLockOrder(genres).map((genre) =>
      tx.genre.upsert({
        where: { tmdbId: genre.id },
        create: { tmdbId: genre.id, name: genre.name },
        update: { name: genre.name },
        select: { id: true },
      }),
    ),
  );
  await tx.titleGenre.deleteMany({ where: { titleId } });
  await tx.titleGenre.createMany({
    data: rows.map((row) => ({ titleId, genreId: row.id })),
    skipDuplicates: true,
  });
}
