import "server-only";
import type { ListItem, RatingValue } from "@juno/shared";
import type { Prisma } from "@/generated/prisma/client";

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
