import { FORM_ERROR_KEY, type ListStatus, type RatingValue } from "@juno/shared";

import { MOCK_DELAY_MS, MOCK_FAILING_TMDB_ID } from "@/mocks/movies";

// My lists and my ratings, as in docs/api/web_routes.md (#161). Errors use the
// team format: { errors: { field: message } }, "_" for errors with no field.
//
// TODO(#158): call the route handlers instead of the mocks:
//   POST   /api/me/lists/{status}/movies          addToList
//   DELETE /api/me/lists/{status}/movies/{tmdbId} removeFromList
//   PUT    /api/me/movies/{tmdbId}/rating         rateMovie
//   DELETE /api/me/movies/{tmdbId}/rating         removeRating

export type ApiResult = { ok: true } | { ok: false; errors: Record<string, string> };

// A movie can only be rated once it is watched, at least in part (#161, "My ratings").
export const RATEABLE: readonly ListStatus[] = ["watching", "watched", "dropped"];

export function canRate(status: ListStatus | null): boolean {
  return status !== null && RATEABLE.includes(status);
}

const wait = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

async function mock(tmdbId: number): Promise<ApiResult> {
  await wait();
  return tmdbId === MOCK_FAILING_TMDB_ID
    ? { ok: false, errors: { [FORM_ERROR_KEY]: "Something went wrong" } }
    : { ok: true };
}

// Puts the movie in a list, or moves it there (a movie is in one list at most).
// Moving it to to_be_watched also removes my rating on the server.
export async function addToList(status: ListStatus, tmdbId: number): Promise<ApiResult> {
  void status;
  return mock(tmdbId);
}

// Removes the movie from my lists. My rating is removed with it.
export async function removeFromList(status: ListStatus, tmdbId: number): Promise<ApiResult> {
  void status;
  return mock(tmdbId);
}

export async function rateMovie(tmdbId: number, value: RatingValue): Promise<ApiResult> {
  void value;
  return mock(tmdbId);
}

export async function removeRating(tmdbId: number): Promise<ApiResult> {
  return mock(tmdbId);
}
