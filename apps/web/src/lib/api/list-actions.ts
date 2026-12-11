import { FORM_ERROR_KEY, type ListStatus, type RatingValue } from "@juno/shared";

// The list and rating buttons (#91, #93), on the real routes of #217
// (docs/api/web_routes.md "My lists" and "My ratings"). Called from the
// browser: the session cookie says who I am. Errors use the team format:
// { errors: { field: message } }, "_" for errors with no field.

export type ApiResult = { ok: true } | { ok: false; errors: Record<string, string> };

// The functions useTracking calls. The design system page passes its own,
// so its demo works without an account.
export type ListActions = {
  addToList: (status: ListStatus, tmdbId: number) => Promise<ApiResult>;
  removeFromList: (status: ListStatus, tmdbId: number) => Promise<ApiResult>;
  rateMovie: (tmdbId: number, value: RatingValue) => Promise<ApiResult>;
  removeRating: (tmdbId: number) => Promise<ApiResult>;
};

// A movie can only be rated once it is watched, at least in part (#161, "My ratings").
export const RATEABLE: readonly ListStatus[] = ["watching", "watched", "dropped"];

export function canRate(status: ListStatus | null): boolean {
  return status !== null && RATEABLE.includes(status);
}

const OFFLINE = { [FORM_ERROR_KEY]: "Could not reach JUNO. Check your connection." };
const UNKNOWN = { [FORM_ERROR_KEY]: "Something went wrong" };

async function call(url: string, init: RequestInit): Promise<ApiResult> {
  try {
    const response = await fetch(url, init);
    if (response.ok) return { ok: true };
    const data = (await response.json().catch(() => null)) as { errors?: Record<string, string> } | null;
    return { ok: false, errors: data?.errors ?? UNKNOWN };
  } catch {
    return { ok: false, errors: OFFLINE };
  }
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export const listActions: ListActions = {
  // Puts the movie in a list, or moves it there (a movie is in one list at most).
  // Moving it to to_be_watched also removes my rating on the server.
  addToList: (status, tmdbId) => call(`/api/me/lists/${status}/movies`, json("POST", { tmdbId })),
  // Removes the movie from my lists. My rating is removed with it.
  removeFromList: (status, tmdbId) => call(`/api/me/lists/${status}/movies/${tmdbId}`, { method: "DELETE" }),
  // 409 when the movie is not in watching, watched or dropped.
  rateMovie: (tmdbId, value) => call(`/api/me/movies/${tmdbId}/rating`, json("PUT", { value })),
  removeRating: (tmdbId) => call(`/api/me/movies/${tmdbId}/rating`, { method: "DELETE" }),
};
