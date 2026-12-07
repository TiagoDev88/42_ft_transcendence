import type { JunoRating } from "@juno/shared";

// The JUNO users' average rating of a movie (#205, `junoRating` in
// docs/api/web_routes.md), rounded to one decimal on the server so the website
// and the Public API show the same number.
// Pure: no database, no `server-only`, so the unit tests import it.

/**
 * Builds `junoRating` from the ratings of a movie.
 * @param average - The average of the movie's ratings (Postgres `AVG`), or
 * null when there are none.
 * @param count - How many ratings the movie has.
 * @returns The average rounded to one decimal and the count, or null when
 * nobody rated the movie.
 */
export function toJunoRating(average: number | null, count: number): JunoRating | null {
  if (count === 0 || average === null) {
    return null;
  }
  return { average: Math.round(average * 10) / 10, count };
}
