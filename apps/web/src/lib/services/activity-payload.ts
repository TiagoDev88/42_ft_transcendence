import type { Activity, ActivityMovie, EventUser, ListStatus, RatingValue } from "@juno/shared";

// The payload of the `activity:new` event (#208, docs/realtime/events.md),
// built from a row that was just saved. The id is stable for each saved
// version of the row (`tracking:<id>:<updatedAt>`, `rating:<id>:<updatedAt>`),
// so the feed can drop a live event it already has from history; `createdAt`
// is the time of the action, the row's `updatedAt`.
// Pure: no database, no `server-only`, so the unit tests check these payloads
// against Edgar's `internalEventSchema`.

/** The row an event describes: its id and the time it was saved. */
export type SavedRow = {
  id: number;
  updatedAt: Date;
};

/**
 * The event for a movie added to or moved between lists.
 * @param actor - The user who made the change.
 * @param movie - The movie, as the feed shows it.
 * @param row - The saved `Tracking` row.
 * @param status - The list the movie is now in.
 * @returns `kind: "watched"` for `watched` (also a re-watch), otherwise `kind: "list"`.
 */
export function listActivity(
  actor: EventUser,
  movie: ActivityMovie,
  row: SavedRow,
  status: ListStatus,
): Activity {
  const savedAt = row.updatedAt.toISOString();
  const base = { id: `tracking:${row.id}:${savedAt}`, actor, movie, createdAt: savedAt };
  return status === "watched"
    ? { ...base, kind: "watched", status }
    : { ...base, kind: "list", status };
}

/**
 * The event for a movie rated, or whose rating changed.
 * @param actor - The user who rated.
 * @param movie - The movie, as the feed shows it.
 * @param row - The saved `TitleRating` row.
 * @param rating - The new rating, 1 to 5.
 * @returns The `kind: "rating"` event.
 */
export function ratingActivity(
  actor: EventUser,
  movie: ActivityMovie,
  row: SavedRow,
  rating: RatingValue,
): Activity {
  const savedAt = row.updatedAt.toISOString();
  return { id: `rating:${row.id}:${savedAt}`, actor, movie, kind: "rating", rating, createdAt: savedAt };
}
