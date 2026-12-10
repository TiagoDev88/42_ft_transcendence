import "server-only";
import {
  listPageSchema,
  listStatusSchema,
  tmdbIdSchema,
  toApiErrors,
  type AllLists,
  type ListItem,
  type ListStatus,
  type MovieDetails,
  type Paginated,
} from "@juno/shared";
import * as z from "zod";

import { getMovieDetails } from "@/lib/services/movie-page";
import { TmdbError } from "@/lib/tmdb-api/errors";
import { tmdbErrorResponse } from "@/lib/tmdb-api/http-errors";
import type { ApiKeyHandler } from "./api-key-auth";
import { getAllLists, getListPage } from "./list-items";
import { serverErrorResponse } from "./server-error";

// The GET routes of the Public API (#47, auth D-3). Contract:
// docs/api/public_api_routes.md. Each route file wraps one of these handlers in
// withApiKey(), so the handler only runs with a valid key, and the user is
// ALWAYS the key's owner (owner.userId): never a value from the URL or the body.
//
// The data functions are passed in, so the tests can use fakes instead of the
// database (like ApiKeyStore in api-key-auth.ts).

export type PublicApiData = {
  getAllLists(userId: string): Promise<AllLists>;
  getListPage(userId: string, status: ListStatus, page: number): Promise<Paginated<ListItem>>;
  /** The website's movie page service (#217): TMDB data plus my status and rating. */
  getMovieDetails(userId: string, tmdbId: number): Promise<MovieDetails>;
};

export const databaseData: PublicApiData = { getAllLists, getListPage, getMovieDetails };

export type ListRouteContext = { params: Promise<{ status: string }> };
export type MovieRouteContext = { params: Promise<{ tmdbId: string }> };

// status and page are checked together, so the 400 lists every wrong field.
const listQuerySchema = z.object({
  status: listStatusSchema,
  page: listPageSchema,
});

// The path parameters in an object, so a 400 names the field: { "errors": { "tmdbId": ... } }.
const movieParamsSchema = z.object({ tmdbId: tmdbIdSchema });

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
