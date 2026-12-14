import "server-only";
import type { ListStatus, MyRating, RatingValue } from "@juno/shared";
import { prisma } from "@/lib/prisma";
import { clearFriendActivity } from "@/lib/notifications/triggers";
import { notifyFriends } from "./activity";
import { ratingActivity } from "./activity-payload";
import { withRetry } from "./retry";

// The rating service (#207, docs/api/web_routes.md "My ratings"). Receives a
// `userId`, so the website routes (session) and the Public API (API key)
// share the rule: a movie can only be rated after watching it.
// Concurrency (#27): `rateMovie` checks the list and writes the rating in one
// Serializable transaction, so a removal at the same moment cannot leave a
// rating on a movie that is no longer watched; Postgres cancels one of the two
// (P2034) and it is tried again. Prisma's docs do not promise a single
// `INSERT ... ON CONFLICT` for a compound unique key, so two ratings at the
// same moment may also hit the unique key (P2002): tried again too, and the
// second attempt updates the row (see retry.ts).
// Never calls TMDB: a movie I can rate is in one of my lists, so it is stored.
// After a saved rating, the user's friends get `activity:new` (#208), outside
// the transaction; removing a rating sends nothing.

/** The lists whose movies can be rated: watched, at least in part. */
const CAN_RATE: readonly ListStatus[] = ["watched", "watching", "dropped"];

/**
 * The two ways a rating request can fail:
 * - `not_watched`: the movie is in none of my lists, or in `to_be_watched` → 409.
 * - `no_rating`: there is no rating to remove → 404.
 */
export type RatingErrorKind = "not_watched" | "no_rating";

/** An error from the rating service. Routes read `kind` to choose the HTTP answer. */
export class RatingError extends Error {
  constructor(readonly kind: RatingErrorKind) {
    super(`Rating request failed: ${kind}`);
    this.name = "RatingError";
  }
}

/**
 * Sets or changes my rating of a movie I have watched.
 * @param userId - The user who rates (session or API key).
 * @param tmdbId - TMDB's movie id, already validated.
 * @param value - Whole stars from 1 to 5, already validated.
 * @returns The saved rating.
 * @throws {@link RatingError} `not_watched` when the movie is in none of my
 * lists or in `to_be_watched`.
 */
export async function rateMovie(
  userId: string,
  tmdbId: number,
  value: RatingValue,
): Promise<MyRating> {
  const { movie, saved } = await withRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const tracking = await tx.tracking.findFirst({
          where: { userId, title: { tmdbId } },
          select: {
            status: true,
            titleId: true,
            title: { select: { tmdbId: true, title: true, posterPath: true } },
          },
        });
        if (!tracking || !CAN_RATE.includes(tracking.status)) {
          throw new RatingError("not_watched");
        }
        const saved = await tx.titleRating.upsert({
          where: { userId_titleId: { userId, titleId: tracking.titleId } },
          create: { userId, titleId: tracking.titleId, value },
          update: { value },
          select: { id: true, updatedAt: true },
        });
        return { movie: tracking.title, saved };
      },
      { isolationLevel: "Serializable" },
    ),
  );

  await notifyFriends(userId, (actor) => ratingActivity(actor, movie, saved, value));
  return { tmdbId, value };
}

/**
 * Removes my rating of a movie, in one statement.
 * @param userId - The user whose rating is removed.
 * @param tmdbId - TMDB's movie id, already validated.
 * @throws {@link RatingError} `no_rating` when there was no rating.
 */
export async function removeRating(userId: string, tmdbId: number): Promise<void> {
  const { count } = await prisma.titleRating.deleteMany({
    where: { userId, title: { tmdbId } },
  });
  if (count === 0) {
    throw new RatingError("no_rating");
  }
  // A friend's "rated" notification of this movie is gone with the rating (#142).
  await clearFriendActivity(userId, tmdbId, true);
}
