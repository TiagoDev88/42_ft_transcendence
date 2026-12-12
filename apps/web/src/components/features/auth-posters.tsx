import { connection } from "next/server";

import { MoviePoster } from "@/components/features/movie-poster";
import { cachedDiscoverMovies } from "@/lib/tmdb-api/cached";
import { cn } from "@/lib/utils";

// One TMDB page: 20 movies, about three rows of 7.
const COUNT = 20;
const COLUMNS = 7;

// The posters wall behind the Log in and Sign up banner: TMDB's best rated
// movies, tilted and bigger than the banner, so it runs past every edge and
// the banner cuts it (overflow-hidden on the section). Cached by
// cachedDiscoverMovies. Decorative (aria-hidden): nothing here is needed to log in.
export async function AuthPosters() {
  // Render at request time, never into the static shell at `next build`: the
  // TMDB token only exists at runtime (compose), so a build-time render would
  // ship the empty tiles. The TMDB answer is still cached (cachedDiscoverMovies).
  await connection();
  let posters: { id: number; title: string; posterPath: string }[] = [];
  try {
    const page = await cachedDiscoverMovies({ genre: null, year: null, minRating: null, sort: "top" }, 1);
    posters = page.results
      .filter((movie): movie is typeof movie & { posterPath: string } => Boolean(movie.posterPath))
      .slice(0, COUNT)
      .map((movie) => ({ id: movie.tmdbId, title: movie.title, posterPath: movie.posterPath }));
  } catch {
    // TMDB down or no token: the empty tiles below.
  }
  // A few movies without a poster leave holes: below 15, use the tiles.
  if (posters.length < 15) return <AuthPosterTiles />;

  return (
    <PosterWall>
      {posters.map((movie, i) => (
        <MoviePoster
          key={movie.id}
          title={movie.title}
          posterPath={movie.posterPath}
          size="w185"
          showTitle={false}
          // The wall is tilted and moved up, so the top edge cuts the first
          // row: it loads as usual. The rows below are on screen and one of
          // them holds the largest image of the page (LCP), so they load now.
          eager={i >= COLUMNS}
          className={cn("shadow-poster", stagger(i))}
        />
      ))}
    </PosterWall>
  );
}

// Without TMDB (and while the posters load): empty tiles, in the list colours.
const tileColours = ["from-success-muted", "from-accent-muted", "from-surface-raised", "from-danger-muted"];

export function AuthPosterTiles() {
  return (
    <PosterWall>
      {Array.from({ length: COUNT }, (_, i) => (
        <span
          key={i}
          className={cn(
            "aspect-(--poster-ratio) rounded-md border border-poster-border bg-linear-to-br to-bg shadow-poster",
            tileColours[i % tileColours.length],
            stagger(i),
          )}
        />
      ))}
    </PosterWall>
  );
}

// Every second column sits lower, like posters pinned to a wall.
function stagger(i: number): string | false {
  return (i % COLUMNS) % 2 === 1 && "translate-y-8 md:translate-y-14";
}

// Wider than the banner (twice as wide on phones, 175% from md up) and moved
// left and up, so after the tilt it covers the whole banner and is cut on
// every side.
function PosterWall({ children }: { children: React.ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-16 -left-1/2 grid w-2/1 -rotate-12 grid-cols-7 gap-3 opacity-80 md:-top-24 md:-left-2/5 md:w-7/4 md:gap-5"
    >
      {children}
    </div>
  );
}
