import type { ListStatus } from "@juno/shared";
import { Bookmark, CircleCheck, CircleOff, CirclePlay, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { MovieCard } from "@/components/features/movie-card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkTabs } from "@/components/ui/link-tabs";
import { Pagination } from "@/components/ui/pagination";
import { SectionHeader } from "@/components/ui/section-header";
import { listStatusLabel } from "@/components/ui/status-badge";
import { getListCounts, getMyList } from "@/lib/api/lists";
import { requirePageUser } from "@/lib/api/require-user";
import { listHref, listOrder, statusFromTab } from "@/lib/lists";

export const metadata: Metadata = { title: "My lists · JUNO" };

const empty: Record<ListStatus, { icon: LucideIcon; title: string; text: string }> = {
  watching: {
    icon: CirclePlay,
    title: "Nothing in Watching",
    text: "Movies you are watching now show up here.",
  },
  to_be_watched: {
    icon: Bookmark,
    title: "Your watchlist is empty",
    text: "Save the movies you want to watch later.",
  },
  watched: {
    icon: CircleCheck,
    title: "No watched movies yet",
    text: "Mark a movie as Watched to rate it and keep it here.",
  },
  dropped: {
    icon: CircleOff,
    title: "Nothing dropped",
    text: "Movies you stop watching end up here.",
  },
};

// "2" → 2. Anything that is not a page number opens the first page.
function parsePage(value: string | string[] | undefined): number {
  return typeof value === "string" && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;
}

// My lists (#92): one tab per list, with its count, in the URL
// (/lists?tab=to-be-watched&page=2), so the sidebar links and Back work.
// Rows on phones, a grid of posters from md up, 20 per page.
export default async function ListsPage({ searchParams }: PageProps<"/lists">) {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const query = await searchParams;
  const status = statusFromTab(typeof query.tab === "string" ? query.tab : null);
  const page = parsePage(query.page);
  const [counts, list] = await Promise.all([getListCounts(me.id), getMyList(status, page)]);

  // A page past the end (the list got shorter, or a typed URL): go to the last one.
  if (list.results.length === 0 && list.totalPages > 0) redirect(listHref(status, list.totalPages));

  const e = empty[status];

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <SectionHeader as="h1" eyebrow="My library" title="My lists" />

      <LinkTabs
        label="My lists"
        tabs={listOrder.map((s) => ({
          href: listHref(s),
          label: listStatusLabel[s],
          active: s === status,
          count: counts[s],
          countLabel: "movies",
        }))}
      />

      {list.results.length === 0 ? (
        <EmptyState
          icon={e.icon}
          title={e.title}
          text={e.text}
          action={
            <Link href="/discover" className={buttonVariants()}>
              Discover movies
            </Link>
          }
        />
      ) : (
        <section aria-label={listStatusLabel[status]} className="flex flex-col gap-8">
          <ul className="flex flex-col gap-3 md:grid md:grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] md:gap-x-4 md:gap-y-7">
            {list.results.map((movie) => (
              <li key={movie.tmdbId}>
                <MovieCard movie={movie} layout="auto" />
              </li>
            ))}
          </ul>
          <Pagination page={list.page} totalPages={list.totalPages} hrefFor={(p) => listHref(status, p)} />
        </section>
      )}
    </div>
  );
}
