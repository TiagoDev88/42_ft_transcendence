import "server-only";
import {
  FORM_ERROR_KEY,
  listPageSchema,
  listStatusSchema,
  toApiErrors,
  type AllLists,
  type ListItem,
  type ListStatus,
  type Paginated,
} from "@juno/shared";
import * as z from "zod";

import type { ApiKeyHandler } from "./api-key-auth";
import { getAllLists, getListPage } from "./list-items";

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
};

export const databaseData: PublicApiData = { getAllLists, getListPage };

export type ListRouteContext = { params: Promise<{ status: string }> };

// status and page are checked together, so the 400 lists every wrong field.
const listQuerySchema = z.object({
  status: listStatusSchema,
  page: listPageSchema,
});

// A bug or a database failure: log it here, answer without any detail.
function serverError(route: string, error: unknown): Response {
  console.error(`Public API ${route} failed:`, error);
  return Response.json({ errors: { [FORM_ERROR_KEY]: "Something went wrong" } }, { status: 500 });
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
