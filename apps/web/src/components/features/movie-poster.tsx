import Image from "next/image";

import { posterUrl, type PosterSize } from "@/lib/tmdb";
import { cn } from "@/lib/utils";

type MoviePosterProps = {
  title: string;
  posterPath: string | null;
  size?: PosterSize;
  // Width the poster takes on screen, so the browser picks the right file.
  sizes?: string;
  // Small posters (rows) leave out the title: it is written next to them.
  // "md": only from md up, for cards that are rows on phones.
  showTitle?: boolean | "md";
  // Load now instead of when scrolled into view: for posters seen without
  // scrolling (the movie page poster, the first cards of a grid), so the
  // largest image of the page is not delayed (#28).
  eager?: boolean;
  className?: string;
};

// How many cards at the top of a grid load their poster eagerly: about the
// first row on a phone and on a laptop.
export const EAGER_POSTERS = 4;

// 2:3 poster from TMDB. Without a poster, the title on a dark gradient, as in
// the design. Decorative (alt=""): the title is always written next to it.
export function MoviePoster({
  title,
  posterPath,
  size = "w342",
  sizes = "170px",
  showTitle = true,
  eager = false,
  className,
}: MoviePosterProps) {
  const src = posterUrl(posterPath, size);
  return (
    <span
      className={cn(
        "relative block aspect-(--poster-ratio) overflow-hidden rounded-md border border-poster-border bg-linear-to-br from-surface-raised to-bg",
        className,
      )}
    >
      {src ? (
        // unoptimized: the browser loads the image from TMDB, not through our server.
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          loading={eager ? "eager" : "lazy"}
          unoptimized
          className="object-cover"
        />
      ) : showTitle ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-0 items-end p-3 font-display text-lg leading-tight text-poster-text",
            showTitle === "md" ? "hidden md:flex" : "flex",
          )}
        >
          {title}
        </span>
      ) : null}
    </span>
  );
}
