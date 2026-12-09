// Public API: the routes called with an API key (auth D-3, #15).
// Contract: docs/api/public_api_routes.md (#47).
import * as z from "zod";

import type { ListItem, ListStatus } from "./lists.js";

const TMDB_ID_RULE = "Invalid TMDB id";

/**
 * `{tmdbId}` in a path, e.g. `GET /api/movies/{tmdbId}`. It arrives as text:
 * "27205" → 27205. A positive whole number that fits a database `Int`
 * (int32), so a huge id answers 400, never 500. No sign, no decimals, no
 * spaces, no leading zeros.
 */
export const tmdbIdSchema = z
  .string({ error: TMDB_ID_RULE })
  .regex(/^[1-9]\d*$/, { error: TMDB_ID_RULE })
  .transform(Number)
  .pipe(z.int32({ error: TMDB_ID_RULE }).positive({ error: TMDB_ID_RULE }));

/**
 * `GET /api/lists`: every movie of my four lists, grouped by status, last
 * change first. The four keys are always present; an empty list is `[]`.
 */
export type AllLists = {
  lists: Record<ListStatus, ListItem[]>;
};
