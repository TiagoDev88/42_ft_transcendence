import { genreIdSchema, listSortSchema, searchTextSchema, type ListSort, type ListStatus } from "@juno/shared";

// The four lists in the order of the sidebar and the tabs of /lists.
export const listOrder: ListStatus[] = ["watching", "to_be_watched", "watched", "dropped"];

// The ?tab= value of /lists for each list (screens.md, Navigation map).
export const listTab: Record<ListStatus, string> = {
  watching: "watching",
  to_be_watched: "to-be-watched",
  watched: "watched",
  dropped: "dropped",
};

// ?tab=to-be-watched → "to_be_watched". No tab, or an unknown one, opens Watching.
export function statusFromTab(tab: string | null | undefined): ListStatus {
  return listOrder.find((s) => listTab[s] === tab) ?? "watching";
}

// The search inside a list (#96, Advanced search #13): text in the title, one
// genre and the order. In the URL, so Back, reloads and the tabs keep it.
export type ListFilters = { q: string; genre: number | null; sort: ListSort };

export const noListFilters: ListFilters = { q: "", genre: null, sort: "updated" };

export const listSortLabel: Record<ListSort, string> = {
  updated: "Last change",
  name: "Title (A–Z)",
  release: "Release date",
};

type Query = Record<string, string | string[] | undefined>;

// ?q=&genre=&sort= → ListFilters, with the same rules as the route (#219).
// Anything invalid is ignored, so a typed URL never breaks the page.
export function parseListFilters(query: Query): ListFilters {
  const one = (key: string) => (typeof query[key] === "string" ? query[key] : undefined);
  const q = searchTextSchema.safeParse(one("q"));
  const genre = genreIdSchema.safeParse(one("genre"));
  const sort = listSortSchema.safeParse(one("sort"));
  return {
    q: q.success ? q.data : "",
    genre: genre.success ? genre.data : null,
    sort: sort.success ? sort.data : "updated",
  };
}

export function hasListFilters(f: ListFilters): boolean {
  return f.q !== "" || f.genre !== null;
}

// The address of a list. The defaults are left out, so the URL stays short.
export function listHref(status: ListStatus, page = 1, filters: ListFilters = noListFilters): string {
  const search = new URLSearchParams({ tab: listTab[status] });
  if (filters.q) search.set("q", filters.q);
  if (filters.genre !== null) search.set("genre", String(filters.genre));
  if (filters.sort !== "updated") search.set("sort", filters.sort);
  if (page > 1) search.set("page", String(page));
  return `/lists?${search}`;
}
