import type { Genre } from "@juno/shared";
import { CloudOff, SearchX, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { DiscoverFilters, DiscoverSort } from "@/components/features/discover-filters";
import { MovieCard } from "@/components/features/movie-card";
import { EAGER_POSTERS } from "@/components/features/movie-poster";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { SectionHeader } from "@/components/ui/section-header";
import { exploreMovies, getGenres, searchMovies } from "@/lib/api/catalog";
import { requirePageUser } from "@/lib/api/require-user";
import { discoverHref, noFilters, parseDiscover, type DiscoverParams } from "@/lib/discover";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Discover · JUNO" };

const chip = cn(
  "inline-flex h-11 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3.5 text-sm text-text",
  "hover:bg-surface-raised md:h-(--control-sm)",
);

// The filters in use, as chips that remove one filter each.
function activeChips(p: DiscoverParams, genres: Genre[]) {
  const chips: { label: string; href: string }[] = [];
  if (p.genre !== null) {
    const name = genres.find((g) => g.id === p.genre)?.name ?? "Genre";
    chips.push({ label: name, href: discoverHref({ ...p, genre: null, page: 1 }) });
  }
  if (p.year !== null) chips.push({ label: String(p.year), href: discoverHref({ ...p, year: null, page: 1 }) });
  if (p.minRating !== null) {
    chips.push({ label: `${p.minRating}+ rating`, href: discoverHref({ ...p, minRating: null, page: 1 }) });
  }
  return chips;
}

// Discover (#95): search TMDB by title, or browse it with filters and sorting.
// Everything is in the URL, so Back, links and reloads keep the results.
// With no search and no filters it shows the popular movies.
export default async function DiscoverPage({ searchParams }: PageProps<"/discover">) {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  await requirePageUser();
  const params = parseDiscover(await searchParams);
  const searching = params.q !== "";
  const [genres, movies] = await Promise.all([
    getGenres(),
    searching ? searchMovies(params.q, params.page) : exploreMovies(params, params.page),
  ]);

  // A page past the end (a typed URL, or fewer results now): go to the last one.
  if (movies.results.length === 0 && movies.totalPages > 0) {
    redirect(discoverHref({ ...params, page: movies.totalPages }));
  }

  const chips = searching ? [] : activeChips(params, genres);
  const found = movies.totalResults === 1 ? "1 movie" : `${movies.totalResults.toLocaleString("en")} movies`;

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <SectionHeader as="h1" eyebrow="TMDB catalog" title="Discover" />

      <form action="/discover" role="search">
        <SearchInput
          name="q"
          size="lg"
          aria-label="Search movies by title"
          placeholder="Search movies by title"
          defaultValue={params.q}
          key={params.q}
        />
      </form>

      {searching ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-muted" aria-live="polite">
            {found} for <span className="text-text">“{params.q}”</span>
          </p>
          <Link href="/discover" className={chip}>
            <X aria-hidden="true" size={14} strokeWidth={1.5} />
            Clear search
          </Link>
        </div>
      ) : (
        <>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
            <DiscoverFilters params={params} genres={genres} key={discoverHref(params)} />
            {chips.map((c) => (
              <Link key={c.label} href={c.href} className={cn(chip, "shrink-0")}>
                {c.label}
                <X aria-hidden="true" size={14} strokeWidth={1.5} />
                <span className="sr-only">, remove filter</span>
              </Link>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-text-muted" aria-live="polite">
              {!movies.error && found}
            </p>
            <DiscoverSort params={params} />
          </div>
        </>
      )}

      {movies.error ? (
        // TMDB down or too busy: say so, and let the user try again.
        <EmptyState
          icon={CloudOff}
          title="The catalog is not available"
          text={`${movies.error}.`}
          action={
            <Link href={discoverHref(params)} className={buttonVariants({ variant: "outline" })}>
              Try again
            </Link>
          }
        />
      ) : movies.results.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={searching ? "No movies with this title" : "No movies match these filters"}
          text={searching ? "Check the spelling or try fewer words." : "Remove a filter to see more movies."}
          action={
            <Link
              href={searching ? "/discover" : discoverHref({ ...params, ...noFilters, page: 1 })}
              className={buttonVariants({ variant: "outline" })}
            >
              {searching ? "Clear search" : "Clear filters"}
            </Link>
          }
        />
      ) : (
        <section aria-label="Results" className="flex flex-col gap-8">
          <ul className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] md:gap-x-4 md:gap-y-7">
            {movies.results.map((m, i) => (
              <li key={m.tmdbId}>
                <MovieCard movie={{ ...m, status: m.myStatus }} eager={i < EAGER_POSTERS} />
              </li>
            ))}
          </ul>
          <Pagination
            page={movies.page}
            totalPages={movies.totalPages}
            hrefFor={(page) => discoverHref({ ...params, page })}
          />
        </section>
      )}
    </div>
  );
}
