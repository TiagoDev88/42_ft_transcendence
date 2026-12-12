"use client";

import { useState } from "react";

import { ListSelector } from "@/components/features/list-selector";
import { MovieCard } from "@/components/features/movie-card";
import { MovieRating } from "@/components/features/movie-rating";
import { ListActionsContext, useTracking } from "@/components/features/use-tracking";
import { FORM_ERROR_KEY } from "@juno/shared";
import type { ListActions } from "@/lib/api/list-actions";
import { MOCK_DELAY_MS, MOCK_FAILING_TMDB_ID } from "@/mocks/movies";
import { StarRating } from "@/components/ui/star-rating";
import { mockListItems } from "@/mocks/movies";
import type { RatingValue } from "@juno/shared";

function Demo({ title, rule, children }: { title: string; rule: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-xl">{title}</h3>
        <p className="text-sm leading-snug text-text-muted">{rule}</p>
      </div>
      {children}
    </section>
  );
}

// The list and the rating of one movie together, as on the movie page (#90).
function TrackingDemo() {
  const movie = mockListItems[2];
  const tracking = useTracking(movie);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-text-muted">
        <span className="font-medium text-text">{movie.title}</span> starts in To be watched, so it cannot be rated yet.
        Move it to Watching, rate it, then move it back.
      </p>
      <ListSelector title={movie.title} tracking={tracking} size="md" className="max-w-xs" />
      <MovieRating tracking={tracking} />
    </div>
  );
}

// The demo saves nothing: every change succeeds after a short wait, except on
// the last movie, which always fails (to show the rollback and the toast).
async function demoSave(tmdbId: number) {
  await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
  return tmdbId === MOCK_FAILING_TMDB_ID
    ? { ok: false as const, errors: { [FORM_ERROR_KEY]: "Something went wrong" } }
    : { ok: true as const };
}

const demoActions: ListActions = {
  addToList: (_status, tmdbId) => demoSave(tmdbId),
  removeFromList: (_status, tmdbId) => demoSave(tmdbId),
  rateMovie: (tmdbId) => demoSave(tmdbId),
  removeRating: (tmdbId) => demoSave(tmdbId),
};

export function MoviesDemo() {
  const [rating, setRating] = useState<RatingValue | null>(3);

  return (
    <ListActionsContext value={demoActions}>
      <div className="grid gap-6 lg:grid-cols-2">
        <Demo
          title="MovieCard · poster"
          rule="Grids and rows of posters. Change the list from the card; the change shows at once and goes back if it fails. The last movie always fails on save."
        >
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))]">
            {mockListItems.map((m) => (
              <li key={m.tmdbId}>
                <MovieCard movie={m} />
              </li>
            ))}
          </ul>
        </Demo>

        <Demo
          title="MovieCard · row"
          rule="Compact list on phones: small poster, title, year and my rating, and the list."
        >
          <ul className="flex flex-col gap-2.5">
            {mockListItems.map((m) => (
              <li key={m.tmdbId}>
                <MovieCard movie={m} layout="row" />
              </li>
            ))}
          </ul>
        </Demo>

        <Demo
          title="StarRating"
          rule="Whole stars, 1 to 5. Click or use the arrow keys; Remove rating clears it. Read-only next to a movie, with the number for screen readers."
        >
          <StarRating label="Demo rating" value={rating} onChange={setRating} />
          <StarRating
            label="Disabled rating"
            value={null}
            onChange={() => {}}
            disabled
            disabledHint="Add it to Watching, Watched or Dropped to rate it."
          />
          <div className="flex items-center gap-4">
            <StarRating label="Read only" value={4} size="sm" />
            <StarRating label="Read only, not rated" value={null} size="sm" />
          </div>
        </Demo>

        <Demo
          title="List and rating together"
          rule="Only a watched movie can be rated. Moving a rated movie to To be watched, or removing it, asks first: the rating goes too."
        >
          <TrackingDemo />
        </Demo>
      </div>
    </ListActionsContext>
  );
}
