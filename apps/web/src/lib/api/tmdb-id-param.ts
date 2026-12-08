import * as z from "zod";

// TEMPORARY copy of Tiago's `tmdbIdSchema` (PR #210, packages/shared/src/public-api.ts),
// so the movie, rating and list routes (#205, #206, #207) can be written and
// tested before #210 is merged. When it is: delete this file and import
// `tmdbIdSchema` from "@juno/shared" in the three routes. Same rule, same message.

const TMDB_ID_RULE = "Invalid TMDB id";

/**
 * `{tmdbId}` in a path. It arrives as text: "27205" → 27205. A positive whole
 * number that fits a database `Int` (int32), so a huge id answers 400, never
 * 500. No sign, no decimals, no spaces, no leading zeros.
 */
export const tmdbIdParamSchema = z
  .string({ error: TMDB_ID_RULE })
  .regex(/^[1-9]\d*$/, { error: TMDB_ID_RULE })
  .transform(Number)
  .pipe(z.int32({ error: TMDB_ID_RULE }).positive({ error: TMDB_ID_RULE }));
