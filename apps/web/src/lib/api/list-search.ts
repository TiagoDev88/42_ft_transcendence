import type { ListQuery, ListSort, ListStatus } from "@juno/shared";
import type { Prisma } from "@/generated/prisma/client";

// The search inside one list (#219, Advanced search #13): how text, genre and
// sort become the filter and the order of a list page query. Contract:
// docs/api/web_routes.md, "GET /api/me/lists/{status}".
// `%`, `_` and `\` have a special meaning in a SQL pattern and Prisma does not
// escape them (checked on 9 Dec 2026, Prisma 7.10.1: "100%" also found
// "100 Wolves"), so the text is escaped here.
// Pure: no database, no `server-only` (the Prisma import is a type only, gone
// after compilation), so the unit tests import it.

/** What narrows and orders a list page. Empty: the whole list, last change first. */
export type ListSearch = Partial<Omit<ListQuery, "page">>;

/**
 * The order of each `sort`. Every one ends with the row id, so movies with the
 * same title or date never swap between pages.
 */
const LIST_ORDERS: Record<ListSort, Prisma.TrackingOrderByWithRelationInput[]> = {
  updated: [{ updatedAt: "desc" }, { id: "desc" }],
  name: [{ title: { title: "asc" } }, { id: "desc" }],
  release: [{ title: { releaseDate: { sort: "desc", nulls: "last" } } }, { id: "desc" }],
};

/**
 * The order of a list page.
 * @param sort - One of the contract's orders; `updated` when left out.
 * @returns Prisma's `orderBy` for the `tracking` table.
 */
export function listOrder(sort: ListSort = "updated"): Prisma.TrackingOrderByWithRelationInput[] {
  return LIST_ORDERS[sort];
}

/**
 * The movies of one list that match a search. With an empty search, the whole list.
 * @param userId - The owner of the list.
 * @param status - The list.
 * @param search - `q` (text in the title, ignoring case) and `genre` (a TMDB
 * genre id); a movie must match both.
 * @returns Prisma's `where` for the `tracking` table.
 */
export function listWhere(
  userId: string,
  status: ListStatus,
  { q, genre }: ListSearch = {},
): Prisma.TrackingWhereInput {
  const title: Prisma.TitleWhereInput = {
    ...(q !== undefined && { title: { contains: escapePattern(q), mode: "insensitive" } }),
    ...(genre !== undefined && { genres: { some: { genre: { tmdbId: genre } } } }),
  };
  const hasSearch = Object.keys(title).length > 0;
  return { userId, status, ...(hasSearch && { title }) };
}

/**
 * Makes a text match itself in a SQL `LIKE` pattern: `100%` means the sign `%`,
 * not "100 and then anything".
 * @param text - The text to look for.
 * @returns The text with a `\` before each `%`, `_` and `\`.
 */
export function escapePattern(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}
