import {
  FORM_ERROR_KEY,
  type ListItem,
  type ListsOverview,
  type ListStatus,
  type Paginated,
  type RatingValue,
} from "@juno/shared";

import { mockLibrary } from "@/mocks/library";
import { MOCK_DELAY_MS, MOCK_FAILING_TMDB_ID } from "@/mocks/movies";

// My lists and my ratings, as in docs/api/web_routes.md (#161). Errors use the
// team format: { errors: { field: message } }, "_" for errors with no field.
//
// TODO(#158): call the route handlers instead of the mocks:
//   GET    /api/me/lists                          getListCounts
//   GET    /api/me/lists/{status}                 getMyList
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

export const LIST_PAGE_SIZE = 20;

// How many movies each list has (sidebar, tabs of /lists).
export async function getListCounts(): Promise<Record<ListStatus, number>> {
  const counts: Record<ListStatus, number> = {
    watching: 0,
    to_be_watched: 0,
    watched: 0,
    dropped: 0,
  };
  for (const item of mockLibrary) counts[item.status]++;
  return counts;
}

// One list, last change first, 20 per page (#92). Search, genre and sort
// (?q=&genre=&sort=) come with #96.
export async function getMyList(status: ListStatus, page: number): Promise<Paginated<ListItem>> {
  await wait();
  const all = mockLibrary.filter((m) => m.status === status).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const start = (page - 1) * LIST_PAGE_SIZE;
  return {
    page,
    totalPages: Math.ceil(all.length / LIST_PAGE_SIZE),
    totalResults: all.length,
    results: all.slice(start, start + LIST_PAGE_SIZE),
  };
}

// The home page (#80): the latest movies of each list, the counts, and my
// stats. TODO(#158): lists and counts from GET /api/me/lists (ListsOverview);
// the time watched and the ratings need a stats route (to agree with Tiago).
export type Overview = ListsOverview & {
  minutesWatched: number;
  // 1 to 5, one decimal. null when I have rated nothing.
  averageRating: number | null;
  ratingsCount: number;
  // My last 3 ratings, most recent first.
  recentRatings: ListItem[];
};

const OVERVIEW_ROW = 12;

export async function getOverview(): Promise<Overview> {
  await wait();
  const latest = [...mockLibrary].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const lists = { watching: [], to_be_watched: [], watched: [], dropped: [] } as Record<ListStatus, ListItem[]>;
  for (const item of latest) if (lists[item.status].length < OVERVIEW_ROW) lists[item.status].push(item);
  const rated = latest.filter((m) => m.myRating !== null);
  const sum = rated.reduce((total, m) => total + (m.myRating ?? 0), 0);
  return {
    lists,
    counts: await getListCounts(),
    minutesWatched: mockLibrary
      .filter((m) => m.status === "watched")
      .reduce((total, m) => total + (m.runtimeMinutes ?? 0), 0),
    averageRating: rated.length ? Math.round((sum / rated.length) * 10) / 10 : null,
    ratingsCount: rated.length,
    recentRatings: rated.slice(0, 3),
  };
}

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
