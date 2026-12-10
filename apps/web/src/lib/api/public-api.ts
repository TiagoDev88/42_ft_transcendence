import "server-only";
import {
  listPageSchema,
  listStatusSchema,
  ratingValueSchema,
  tmdbIdSchema,
  toApiErrors,
  type AllLists,
  type ListItem,
  type ListStatus,
  type MovieDetails,
  type MyRating,
  type Paginated,
  type RatingValue,
} from "@juno/shared";
import * as z from "zod";

import { addToList, ListError, removeFromList, type ListChange } from "@/lib/services/lists";
import { getMovieDetails } from "@/lib/services/movie-page";
import { RatingError, rateMovie, removeRating, type RatingErrorKind } from "@/lib/services/ratings";
import { TmdbError } from "@/lib/tmdb-api/errors";
import { tmdbErrorResponse } from "@/lib/tmdb-api/http-errors";
import type { ApiKeyHandler } from "./api-key-auth";
import { bodyFields } from "./body-fields";
import { getAllLists, getListPage } from "./list-items";
import { readJsonBody } from "./read-json-body";
import { serverErrorResponse } from "./server-error";

// The routes of the Public API: the GETs (#47) and the writes (#48), auth D-3. Contract:
// docs/api/public_api_routes.md. Each route file wraps one of these handlers in
// withApiKey(), so the handler only runs with a valid key, and the user is
// ALWAYS the key's owner (owner.userId): never a value from the URL or the body.
//
// The data functions are passed in, so the tests can use fakes instead of the
// database (like ApiKeyStore in api-key-auth.ts). The writes call the same
// list and rating services as the website (#217), so the rules are the same:
// a movie is moved between lists (no 409), the wrong list answers 404, rating
// needs a watched movie, and friends get `activity:new` as on the website.

export type PublicApiData = {
  getAllLists(userId: string): Promise<AllLists>;
  getListPage(userId: string, status: ListStatus, page: number): Promise<Paginated<ListItem>>;
  /** The website's movie page service (#217): TMDB data plus my status and rating. */
  getMovieDetails(userId: string, tmdbId: number): Promise<MovieDetails>;
  /** The website's list and rating services (#217). */
  addToList(userId: string, status: ListStatus, tmdbId: number): Promise<{ item: ListItem; change: ListChange }>;
  removeFromList(userId: string, status: ListStatus, tmdbId: number): Promise<void>;
  rateMovie(userId: string, tmdbId: number, value: RatingValue): Promise<MyRating>;
  removeRating(userId: string, tmdbId: number): Promise<void>;
};

export const databaseData: PublicApiData = {
  getAllLists,
  getListPage,
  getMovieDetails,
  addToList,
  removeFromList,
  rateMovie,
  removeRating,
};

export type ListRouteContext = { params: Promise<{ status: string }> };
export type MovieRouteContext = { params: Promise<{ tmdbId: string }> };
export type ListMovieRouteContext = { params: Promise<{ status: string; tmdbId: string }> };

// status and page are checked together, so the 400 lists every wrong field.
const listQuerySchema = z.object({
  status: listStatusSchema,
  page: listPageSchema,
});

// The path parameters in an object, so a 400 names the field: { "errors": { "tmdbId": ... } }.
const movieParamsSchema = z.object({ tmdbId: tmdbIdSchema });

// POST /api/lists/{status}/movies: the path's status and the body's tmdbId,
// checked together. The body's tmdbId is a JSON number (27205, not "27205"),
// with the same int32 rule and message as the website's POST.
const TMDB_ID_RULE = "Invalid TMDB id";
const addToListSchema = z.object({
  status: listStatusSchema,
  tmdbId: z.int32({ error: TMDB_ID_RULE }).positive({ error: TMDB_ID_RULE }),
});

// DELETE /api/lists/{status}/movies/{tmdbId}: both from the path.
const listMovieParamsSchema = z.object({ status: listStatusSchema, tmdbId: tmdbIdSchema });

// PUT /api/movies/{tmdbId}/rating: the path's tmdbId and the body's value.
const rateSchema = z.object({ tmdbId: tmdbIdSchema, value: ratingValueSchema });

// The answer to each rating error, as on the website (web_routes.md, "My ratings").
const RATING_ANSWERS: Record<RatingErrorKind, { status: number; message: string }> = {
  not_watched: { status: 409, message: "Rate a movie after watching it" },
  no_rating: { status: 404, message: "No rating to remove" },
};

function ratingErrorResponse(error: RatingError): Response {
  const answer = RATING_ANSWERS[error.kind];
  return Response.json({ errors: { tmdbId: answer.message } }, { status: answer.status });
}

// Any other failure, with no detail in the body (the detail goes to the log):
// 503 for a busy database (DatabaseBusyError), 500 for anything else.
// Same helper as the website routes (#217), so both answer alike.
function serverError(route: string, error: unknown): Response {
  return serverErrorResponse(`Public API ${route}`, error);
}

/** GET /api/lists: every movie of my four lists. */
export function allListsHandler(data: PublicApiData = databaseData): ApiKeyHandler<unknown> {
  return async (_req, owner) => {
    try {
      return Response.json(await data.getAllLists(owner.userId));
    } catch (error) {
      return serverError("GET /api/lists", error);
    }
  };
}

/** GET /api/lists/{status}?page=: one page of one of my lists. */
export function listHandler(data: PublicApiData = databaseData): ApiKeyHandler<ListRouteContext> {
  return async (req, owner, ctx) => {
    try {
      const { status } = await ctx.params;
      const page = new URL(req.url).searchParams.get("page") ?? "1";

      const parsed = listQuerySchema.safeParse({ status, page });
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      return Response.json(await data.getListPage(owner.userId, parsed.data.status, parsed.data.page));
    } catch (error) {
      return serverError("GET /api/lists/{status}", error);
    }
  };
}

/**
 * GET /api/movies/{tmdbId}: the same movie as the website's movie page
 * (`MovieDetails`), with the key owner's status and rating. TMDB errors get
 * the website's answers: 404 (no such movie), 502 (TMDB failed), 503 (TMDB busy).
 */
export function movieHandler(data: PublicApiData = databaseData): ApiKeyHandler<MovieRouteContext> {
  return async (_req, owner, ctx) => {
    try {
      const parsed = movieParamsSchema.safeParse(await ctx.params);
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }
      return Response.json(await data.getMovieDetails(owner.userId, parsed.data.tmdbId));
    } catch (error) {
      if (error instanceof TmdbError) {
        return tmdbErrorResponse(error);
      }
      return serverError("GET /api/movies/{tmdbId}", error);
    }
  };
}

/**
 * POST /api/lists/{status}/movies: puts a movie in one of my lists, or moves it
 * there. 201 when it was in none of my lists, 200 when it was moved or already
 * there. TMDB is only asked when the movie is not stored yet.
 */
export function addToListHandler(data: PublicApiData = databaseData): ApiKeyHandler<ListRouteContext> {
  return async (req, owner, ctx) => {
    try {
      const body = await readJsonBody(req);
      if (body instanceof Response) {
        return body;
      }
      const { status } = await ctx.params;

      // The path's status wins over a "status" in the body; a "userId" in the
      // body is not read: the user is the key's owner.
      const parsed = addToListSchema.safeParse({ ...bodyFields(body), status });
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      const { item, change } = await data.addToList(owner.userId, parsed.data.status, parsed.data.tmdbId);
      return Response.json(item, { status: change === "created" ? 201 : 200 });
    } catch (error) {
      if (error instanceof TmdbError) {
        return tmdbErrorResponse(error);
      }
      return serverError("POST /api/lists/{status}/movies", error);
    }
  };
}

/**
 * DELETE /api/lists/{status}/movies/{tmdbId}: removes a movie from one of my
 * lists, and my rating of it. Through the wrong list: 404, nothing removed.
 */
export function removeFromListHandler(data: PublicApiData = databaseData): ApiKeyHandler<ListMovieRouteContext> {
  return async (_req, owner, ctx) => {
    try {
      const parsed = listMovieParamsSchema.safeParse(await ctx.params);
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      await data.removeFromList(owner.userId, parsed.data.status, parsed.data.tmdbId);
      return new Response(null, { status: 204 });
    } catch (error) {
      if (error instanceof ListError) {
        return Response.json({ errors: { tmdbId: "Movie not in this list" } }, { status: 404 });
      }
      return serverError("DELETE /api/lists/{status}/movies/{tmdbId}", error);
    }
  };
}

/** PUT /api/movies/{tmdbId}/rating: sets or changes my rating of a movie I watched (or am watching). */
export function rateMovieHandler(data: PublicApiData = databaseData): ApiKeyHandler<MovieRouteContext> {
  return async (req, owner, ctx) => {
    try {
      const body = await readJsonBody(req);
      if (body instanceof Response) {
        return body;
      }
      const { tmdbId } = await ctx.params;

      const parsed = rateSchema.safeParse({ ...bodyFields(body), tmdbId });
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      return Response.json(await data.rateMovie(owner.userId, parsed.data.tmdbId, parsed.data.value));
    } catch (error) {
      if (error instanceof RatingError) {
        return ratingErrorResponse(error);
      }
      return serverError("PUT /api/movies/{tmdbId}/rating", error);
    }
  };
}

/** DELETE /api/movies/{tmdbId}/rating: removes my rating of a movie. */
export function removeRatingHandler(data: PublicApiData = databaseData): ApiKeyHandler<MovieRouteContext> {
  return async (_req, owner, ctx) => {
    try {
      const parsed = movieParamsSchema.safeParse(await ctx.params);
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      await data.removeRating(owner.userId, parsed.data.tmdbId);
      return new Response(null, { status: 204 });
    } catch (error) {
      if (error instanceof RatingError) {
        return ratingErrorResponse(error);
      }
      return serverError("DELETE /api/movies/{tmdbId}/rating", error);
    }
  };
}
