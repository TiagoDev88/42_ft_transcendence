import { CATALOG_MAX_PAGE, type Genre, type MovieDetails, type MovieSummary, type Paginated } from "@juno/shared";

// From TMDB's JSON to our shapes (#172). Pure functions: no request, no token,
// no `server-only`, so the unit tests import them directly.
// TMDB writes "no value" as "" or 0 (using_tmdb.md, section 5): both become
// null here, so no route or table ever stores them.
// The `Tmdb*` types list only the TMDB fields we read, with TMDB's own names.

/** The movie page shows the first actors only (web_routes.md). */
export const CAST_LIMIT = 10;

/** A movie in TMDB's search and discover results. */
export type TmdbMovieResult = {
  id: number;
  title: string;
  poster_path: string | null;
  release_date: string;
  genre_ids: number[];
  vote_average: number;
};

/** One page of TMDB's search or discover results. */
export type TmdbPage = {
  page: number;
  results: TmdbMovieResult[];
  total_pages: number;
  total_results: number;
};

/** TMDB's genre list (`/genre/movie/list`). */
export type TmdbGenreList = {
  genres: Genre[];
};

/** A movie with its credits (`/movie/{id}?append_to_response=credits`). */
export type TmdbMovieDetails = {
  id: number;
  title: string;
  original_title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  overview: string;
  runtime: number;
  vote_average: number;
  genres: Genre[];
  credits: {
    cast: { name: string; character: string; profile_path: string | null }[];
    crew: { name: string; job: string }[];
  };
};

/** A search or discover result, before the route adds `myStatus` and `myRating`. */
export type CatalogMovie = Omit<MovieSummary, "myStatus" | "myRating">;

/** The movie page, before the route adds `myStatus`, `myRating` and `junoRating`. */
export type CatalogMovieDetails = Omit<MovieDetails, "myStatus" | "myRating" | "junoRating">;

/**
 * Turns TMDB's empty text into null.
 * @param value - A TMDB text field, possibly "" or null.
 * @returns The text, or null when it is empty or missing.
 */
export function emptyToNull(value: string | null | undefined): string | null {
  return value ? value : null;
}

/**
 * Turns TMDB's 0 ("unknown") into null.
 * @param value - A TMDB number field, possibly 0 or null.
 * @returns The number, or null when it is 0 or missing.
 */
export function zeroToNull(value: number | null | undefined): number | null {
  return value ? value : null;
}

/**
 * Converts one search or discover result.
 * @param movie - One item of TMDB's `results`.
 * @returns The movie card, with empty values as null.
 */
export function toCatalogMovie(movie: TmdbMovieResult): CatalogMovie {
  return {
    tmdbId: movie.id,
    title: movie.title,
    posterPath: emptyToNull(movie.poster_path),
    releaseDate: emptyToNull(movie.release_date),
    genreIds: movie.genre_ids,
    voteAverage: zeroToNull(movie.vote_average),
  };
}

/**
 * Converts one page of search or discover results.
 * @param page - TMDB's page.
 * @returns Our page, with `totalPages` capped at `CATALOG_MAX_PAGE` (500, `@juno/shared`),
 * and 0 when nothing matches: TMDB answers `total_pages: 1` with no results, and
 * our contract (web_routes.md, *Pagination*) says an empty result has 0 pages.
 */
export function toCatalogPage(page: TmdbPage): Paginated<CatalogMovie> {
  return {
    page: page.page,
    totalPages: page.total_results === 0 ? 0 : Math.min(page.total_pages, CATALOG_MAX_PAGE),
    totalResults: page.total_results,
    results: page.results.map(toCatalogMovie),
  };
}

/**
 * Converts a movie with its credits for the movie page.
 * @param movie - TMDB's movie, fetched with `append_to_response=credits`.
 * @returns The movie page data: the directors from the crew (no repeated
 * names), the first {@link CAST_LIMIT} actors, and empty values as null.
 */
export function toCatalogMovieDetails(movie: TmdbMovieDetails): CatalogMovieDetails {
  const directors = movie.credits.crew
    .filter((person) => person.job === "Director")
    .map((person) => person.name);

  return {
    tmdbId: movie.id,
    title: movie.title,
    originalTitle: movie.original_title,
    posterPath: emptyToNull(movie.poster_path),
    backdropPath: emptyToNull(movie.backdrop_path),
    releaseDate: emptyToNull(movie.release_date),
    voteAverage: zeroToNull(movie.vote_average),
    overview: emptyToNull(movie.overview),
    runtimeMinutes: zeroToNull(movie.runtime),
    genres: movie.genres,
    directors: [...new Set(directors)],
    cast: movie.credits.cast.slice(0, CAST_LIMIT).map((actor) => ({
      name: actor.name,
      character: emptyToNull(actor.character),
      profilePath: emptyToNull(actor.profile_path),
    })),
  };
}
