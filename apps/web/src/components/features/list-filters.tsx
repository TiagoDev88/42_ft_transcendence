"use client";

import type { Genre, ListSort, ListStatus } from "@juno/shared";
import { useRouter } from "next/navigation";

import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { listHref, listSortLabel, listTab, type ListFilters as Filters } from "@/lib/lists";

const ALL = "all";

type ListFiltersProps = {
  status: ListStatus;
  filters: Filters;
  // TMDB's genres; empty when TMDB is down, and then the genre filter hides.
  genres: Genre[];
};

// Search, genre and order inside one of my lists (#96, Advanced search #13),
// e.g. my comedies in To be watched. The search runs on Enter (a GET form, so
// it also works before JavaScript loads); the selects open the new URL at once.
// Each change goes back to page 1.
export function ListFilters({ status, filters, genres }: ListFiltersProps) {
  const router = useRouter();
  const go = (next: Partial<Filters>) => router.push(listHref(status, 1, { ...filters, ...next }));

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end">
      <form action="/lists" role="search" className="md:flex-1">
        <input type="hidden" name="tab" value={listTab[status]} />
        {filters.genre !== null && <input type="hidden" name="genre" value={filters.genre} />}
        {filters.sort !== "updated" && <input type="hidden" name="sort" value={filters.sort} />}
        <SearchInput
          name="q"
          aria-label="Search this list by title"
          placeholder="Search this list by title"
          defaultValue={filters.q}
          maxLength={100}
          // A new search from the URL (a chip, Back) shows its own text.
          key={filters.q}
        />
      </form>
      <div className="grid grid-cols-2 gap-2 md:flex">
        {genres.length > 0 && (
          <Select
            label="Genre"
            hideLabel
            value={filters.genre === null ? ALL : String(filters.genre)}
            onValueChange={(v) => go({ genre: v === ALL ? null : Number(v) })}
            options={[
              { value: ALL, label: "All genres" },
              ...genres.map((g) => ({ value: String(g.id), label: g.name })),
            ]}
            className="md:w-44"
          />
        )}
        <Select
          label="Sort by"
          hideLabel
          value={filters.sort}
          onValueChange={(v) => go({ sort: v as ListSort })}
          options={(Object.keys(listSortLabel) as ListSort[]).map((s) => ({ value: s, label: listSortLabel[s] }))}
          className="md:w-44"
        />
      </div>
    </div>
  );
}
