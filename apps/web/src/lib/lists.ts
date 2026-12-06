import type { ListStatus } from "@juno/shared";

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

export function listHref(status: ListStatus, page = 1): string {
  return `/lists?tab=${listTab[status]}${page > 1 ? `&page=${page}` : ""}`;
}
