"use client";

import type { CatalogSort, Genre } from "@juno/shared";
import { SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Modal, ModalClose } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import {
  activeFilterCount,
  currentYear,
  discoverHref,
  FIRST_YEAR,
  minRatings,
  noFilters,
  sortLabel,
  type DiscoverParams,
} from "@/lib/discover";

const ANY = "any";

type FiltersProps = { params: DiscoverParams; genres: Genre[] };

// "Filters · 2": genre, year and minimum rating in a dialog, so they fit on
// a phone (screens.md). Apply opens the new URL: the filters live there.
export function DiscoverFilters({ params, genres }: FiltersProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [genre, setGenre] = useState(params.genre === null ? ANY : String(params.genre));
  const [year, setYear] = useState(params.year === null ? ANY : String(params.year));
  const [minRating, setMinRating] = useState(params.minRating === null ? ANY : String(params.minRating));
  const count = activeFilterCount(params);

  // Opening again starts from what the page shows, not from a draft that was never applied.
  function onOpenChange(next: boolean) {
    if (next) {
      setGenre(params.genre === null ? ANY : String(params.genre));
      setYear(params.year === null ? ANY : String(params.year));
      setMinRating(params.minRating === null ? ANY : String(params.minRating));
    }
    setOpen(next);
  }

  const value = (v: string) => (v === ANY ? null : Number(v));

  function apply() {
    setOpen(false);
    router.push(
      discoverHref({ ...params, genre: value(genre), year: value(year), minRating: value(minRating), page: 1 }),
    );
  }

  function reset() {
    setOpen(false);
    router.push(discoverHref({ ...params, ...noFilters, page: 1 }));
  }

  const years = Array.from({ length: currentYear() - FIRST_YEAR + 1 }, (_, i) => String(currentYear() - i));

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Filters"
      trigger={
        <Button variant="outline" className="shrink-0 gap-2">
          <SlidersHorizontal aria-hidden="true" size={16} strokeWidth={1.5} />
          Filters
          {count > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{count}</span>
              <span className="sr-only">active</span>
            </>
          )}
        </Button>
      }
      actions={
        <>
          <Button variant="ghost" onClick={reset} disabled={count === 0}>
            Reset
          </Button>
          <ModalClose asChild>
            <Button variant="outline">Cancel</Button>
          </ModalClose>
          <Button onClick={apply}>Apply</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="Genre"
          value={genre}
          onValueChange={setGenre}
          options={[{ value: ANY, label: "Any genre" }, ...genres.map((g) => ({ value: String(g.id), label: g.name }))]}
        />
        <Select
          label="Release year"
          value={year}
          onValueChange={setYear}
          options={[{ value: ANY, label: "Any year" }, ...years.map((y) => ({ value: y, label: y }))]}
        />
        <Select
          label="TMDB rating"
          value={minRating}
          onValueChange={setMinRating}
          options={[
            { value: ANY, label: "Any rating" },
            ...minRatings.map((r) => ({ value: String(r), label: `${r}+ out of 10` })),
          ]}
        />
      </div>
    </Modal>
  );
}

// Popular · Top rated · Newest. Changing it opens page 1 of the new order.
export function DiscoverSort({ params }: { params: DiscoverParams }) {
  const router = useRouter();
  return (
    <Select
      label="Sort by"
      hideLabel
      value={params.sort}
      onValueChange={(sort) => router.push(discoverHref({ ...params, sort: sort as CatalogSort, page: 1 }))}
      options={(Object.keys(sortLabel) as CatalogSort[]).map((s) => ({ value: s, label: sortLabel[s] }))}
      className="w-40"
    />
  );
}
