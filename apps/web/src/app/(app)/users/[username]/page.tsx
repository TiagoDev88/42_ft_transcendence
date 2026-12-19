import type { ListItem, ListStatus } from "@juno/shared";
import { Bookmark, CircleCheck, CircleOff, CirclePlay, Star, Users, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ProfileFriendActions } from "@/components/features/friend-buttons";
import { EAGER_POSTERS, MoviePoster } from "@/components/features/movie-poster";
import { ProfileHeader } from "@/components/features/profile-header";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkTabs } from "@/components/ui/link-tabs";
import { Pagination } from "@/components/ui/pagination";
import { StatTile } from "@/components/ui/stat-tile";
import { listStatusLabel } from "@/components/ui/status-badge";
import { getProfile, getUserList, type UserProfile } from "@/lib/api/profile";
import { requirePageUser } from "@/lib/api/require-user";
import { listTab } from "@/lib/lists";
import { releaseYear } from "@/lib/tmdb";
import { cn } from "@/lib/utils";

// Watched first: it is the list a profile is about (design M-Profile).
const profileTabs: ListStatus[] = ["watched", "watching", "to_be_watched", "dropped"];

const icons: Record<ListStatus, LucideIcon> = {
  watching: CirclePlay,
  to_be_watched: Bookmark,
  watched: CircleCheck,
  dropped: CircleOff,
};

// Same rule as the sign up form: 3 to 20 characters, a-z, 0-9 and _.
const USERNAME = /^[a-z0-9_]{3,20}$/;

function tabFrom(value: string | string[] | undefined): ListStatus {
  return profileTabs.find((s) => listTab[s] === value) ?? "watched";
}

function parsePage(value: string | string[] | undefined): number {
  return typeof value === "string" && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;
}

function profileHref(username: string, status: ListStatus, page = 1): string {
  const tab = status === "watched" ? "" : `tab=${listTab[status]}`;
  const p = page > 1 ? `page=${page}` : "";
  const query = [tab, p].filter(Boolean).join("&");
  return `/users/${username}${query ? `?${query}` : ""}`;
}

async function load(username: string): Promise<UserProfile> {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const profile = USERNAME.test(username) ? await getProfile(username, me.id) : null;
  if (!profile) notFound();
  return profile;
}

export async function generateMetadata({ params }: PageProps<"/users/[username]">): Promise<Metadata> {
  const profile = await load((await params).username);
  return { title: `${profile.name} (@${profile.username}) · JUNO` };
}

// A small poster with its title, year and the owner's rating. Read only: the
// lists are changed on the movie page.
function ProfileMovie({ movie, eager }: { movie: ListItem; eager: boolean }) {
  const year = releaseYear(movie.releaseDate);
  return (
    <Link href={`/movies/${movie.tmdbId}`} className="group flex flex-col gap-1.5 text-text hover:text-text">
      <MoviePoster
        title={movie.title}
        posterPath={movie.posterPath}
        size="w185"
        sizes="(min-width: 768px) 170px, 30vw"
        showTitle="md"
        eager={eager}
      />
      <span className="truncate text-sm font-medium group-hover:underline">{movie.title}</span>
      <span className="flex items-center gap-1.5 text-xs text-text-subtle">
        {year}
        {year && movie.myRating && <span aria-hidden="true">·</span>}
        {movie.myRating && (
          <span className="flex items-center gap-0.5 text-text-muted">
            <Star aria-hidden="true" size={12} strokeWidth={1.5} className="fill-accent text-accent" />
            {movie.myRating}
            <span className="sr-only"> out of 5</span>
          </span>
        )}
      </span>
    </Link>
  );
}

// Profile (#97): my own at /users/<my username>, with "Edit profile", and any
// other user's with the same layout. Tabs for the four lists in the URL
// (?tab=watching&page=2), Watched first.
export default async function ProfilePage({ params, searchParams }: PageProps<"/users/[username]">) {
  const { username } = await params;
  const profile = await load(username);
  const query = await searchParams;
  const status = tabFrom(query.tab);
  const page = parsePage(query.page);
  const list = await getUserList(profile, status, page);

  if (list.results.length === 0 && list.totalPages > 0) redirect(profileHref(username, status, list.totalPages));

  const { stats } = profile;
  const Icon = icons[status];
  const owner = profile.isMe ? "You have" : `${profile.name} has`;

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <ProfileHeader
        name={profile.name}
        username={profile.username}
        image={profile.image}
        bio={profile.bio}
        createdAt={profile.createdAt}
        presenceUserId={profile.isMe ? undefined : profile.id}
        // Mine: Edit profile. Another user's: the friend buttons (#101).
        actions={
          profile.isMe ? (
            <Link href="/settings/profile" className={cn(buttonVariants({ variant: "outline" }), "w-full md:w-auto")}>
              Edit profile
            </Link>
          ) : (
            profile.friendship && (
              <ProfileFriendActions
                user={{ id: profile.id, username: profile.username, name: profile.name, image: profile.image }}
                relationship={profile.friendship}
              />
            )
          )
        }
      />

      <section aria-label="Stats" className="grid grid-cols-3 gap-2 md:gap-4">
        <StatTile icon={CircleCheck} value={stats.lists.watched} label="Watched" className="p-3 md:p-4" />
        <StatTile
          icon={Star}
          value={stats.averageRating === null ? "–" : stats.averageRating.toFixed(1)}
          label="Avg rating"
          className="p-3 md:p-4"
        />
        <StatTile icon={Users} value={stats.friends} label="Friends" className="p-3 md:p-4" />
      </section>

      <LinkTabs
        label={profile.isMe ? "My lists" : `${profile.name}'s lists`}
        tabs={profileTabs.map((s) => ({
          href: profileHref(username, s),
          label: listStatusLabel[s],
          active: s === status,
          count: stats.lists[s],
          countLabel: "movies",
        }))}
      />

      {list.results.length === 0 ? (
        <EmptyState
          icon={Icon}
          title={`Nothing in ${listStatusLabel[status]}`}
          text={`${owner} no movies in this list yet.`}
          action={
            profile.isMe ? (
              <Link href="/discover" className={buttonVariants()}>
                Discover movies
              </Link>
            ) : undefined
          }
        />
      ) : (
        <section aria-label={listStatusLabel[status]} className="flex flex-col gap-8">
          <ul className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] md:gap-x-4 md:gap-y-7">
            {list.results.map((movie, i) => (
              <li key={movie.tmdbId} className="min-w-0">
                <ProfileMovie movie={movie} eager={i < EAGER_POSTERS} />
              </li>
            ))}
          </ul>
          <Pagination page={list.page} totalPages={list.totalPages} hrefFor={(p) => profileHref(username, status, p)} />
        </section>
      )}
    </div>
  );
}
