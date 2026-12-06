// Mock movies for the MovieCard and the rating control until the lists and
// ratings routes exist (#158). Only src/lib/api/ and the design system page
// import this file (D-11). Shapes follow docs/api/web_routes.md (#161).

import type { ListItem, MovieDetails } from "@juno/shared";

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

// The movie page (#90), as GET /api/catalog/movies/{tmdbId} returns it. Same
// movies as above, so the list and the rating match the cards. Only Inception
// has real TMDB images; the others show the placeholders.
const details: MovieDetails[] = [
  {
    tmdbId: 27205,
    title: "Inception",
    originalTitle: "Inception",
    posterPath: "/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg",
    backdropPath: "/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg",
    releaseDate: "2010-07-15",
    voteAverage: 8.373,
    overview:
      "Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets, is offered a chance to regain his old life as payment for a task considered to be impossible: \"inception\", the implantation of another person's idea into a target's subconscious.",
    runtimeMinutes: 148,
    genres: [
      { id: 28, name: "Action" },
      { id: 878, name: "Science Fiction" },
      { id: 80, name: "Crime" },
    ],
    directors: ["Christopher Nolan"],
    cast: [
      {
        name: "Leonardo DiCaprio",
        character: "Dom Cobb",
        profilePath: "/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg",
      },
      { name: "Joseph Gordon-Levitt", character: "Arthur", profilePath: null },
      { name: "Elliot Page", character: "Ariadne", profilePath: null },
      { name: "Tom Hardy", character: "Eames", profilePath: null },
      { name: "Ken Watanabe", character: "Saito", profilePath: null },
      { name: "Marion Cotillard", character: "Mal", profilePath: null },
    ],
    junoRating: { average: 4.2, count: 12 },
    myStatus: "watching",
    myRating: null,
  },
  {
    tmdbId: 915935,
    title: "Anatomy of a Fall",
    originalTitle: "Anatomie d'une chute",
    posterPath: null,
    backdropPath: null,
    releaseDate: "2023-08-23",
    voteAverage: 7.7,
    overview:
      "A woman is suspected of her husband's murder, and their blind son faces a moral dilemma as the sole witness.",
    runtimeMinutes: 151,
    genres: [
      { id: 53, name: "Thriller" },
      { id: 18, name: "Drama" },
    ],
    directors: ["Justine Triet"],
    cast: [
      { name: "Sandra Hüller", character: "Sandra Voyter", profilePath: null },
      { name: "Swann Arlaud", character: "Vincent Renzi", profilePath: null },
      {
        name: "Milo Machado-Graner",
        character: "Daniel Maleski",
        profilePath: null,
      },
    ],
    junoRating: { average: 4.6, count: 5 },
    myStatus: "watched",
    myRating: 5,
  },
  {
    // Not in any list, rated by nobody in JUNO, almost nothing from TMDB:
    // the page with every optional part empty.
    tmdbId: 1000001,
    title: "A Very Quiet Film",
    originalTitle: "A Very Quiet Film",
    posterPath: null,
    backdropPath: null,
    releaseDate: null,
    voteAverage: null,
    overview: null,
    runtimeMinutes: null,
    genres: [],
    directors: [],
    cast: [],
    junoRating: null,
    myStatus: null,
    myRating: null,
  },
  {
    tmdbId: MOCK_FAILING_TMDB_ID,
    title: "Fails on save",
    originalTitle: "Fails on save",
    posterPath: null,
    backdropPath: null,
    releaseDate: "2024-01-01",
    voteAverage: 5.1,
    overview: "Every change to this movie fails, so the rollback and the error toast can be tested.",
    runtimeMinutes: 100,
    genres: [{ id: 99, name: "Documentary" }],
    directors: ["Test Director"],
    cast: [],
    junoRating: { average: 2, count: 1 },
    myStatus: "dropped",
    myRating: 2,
  },
];

export const mockMovieDetails = new Map(details.map((m) => [m.tmdbId, m]));
