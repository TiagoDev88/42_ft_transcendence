// Mock movies for the MovieCard and the rating control until the lists and
// ratings routes exist (#158). Only src/lib/api/ and the design system page
// import this file (D-11). Shapes follow docs/api/web_routes.md (#161).

import type { ListItem } from "@juno/shared";

export const MOCK_DELAY_MS = 500;

// Saving anything for this movie fails, so the rollback and the error toast can be tested.
export const MOCK_FAILING_TMDB_ID = 999999;

const base = { genreIds: [], backdropPath: null, watchedAt: null, updatedAt: "2026-11-29T14:03:00.000Z" };

export const mockListItems: ListItem[] = [
  {
    ...base,
    tmdbId: 27205,
    title: "Inception",
    posterPath: "/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg",
    releaseDate: "2010-07-15",
    runtimeMinutes: 148,
    status: "watching",
    myRating: null,
  },
  {
    ...base,
    tmdbId: 915935,
    title: "Anatomy of a Fall",
    posterPath: null,
    releaseDate: "2023-08-23",
    runtimeMinutes: 151,
    status: "watched",
    myRating: 5,
  },
  {
    ...base,
    tmdbId: 666277,
    title: "Past Lives",
    posterPath: null,
    releaseDate: "2023-06-02",
    runtimeMinutes: 106,
    status: "to_be_watched",
    myRating: null,
  },
  {
    ...base,
    tmdbId: MOCK_FAILING_TMDB_ID,
    title: "Fails on save",
    posterPath: null,
    releaseDate: "2024-01-01",
    runtimeMinutes: 100,
    status: "dropped",
    myRating: 2,
  },
];
