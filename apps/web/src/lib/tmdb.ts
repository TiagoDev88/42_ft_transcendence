// TMDB images. The browser loads them straight from TMDB's image servers, as
// the Privacy Policy says: our server never proxies them (docs/tmdb/using_tmdb.md).
// TODO(#158): read secure_base_url from GET /configuration instead of this constant.
const IMAGE_BASE = "https://image.tmdb.org/t/p";

export type PosterSize = "w185" | "w342" | "w500";
export type BackdropSize = "w780" | "w1280";
export type ProfileSize = "w185";

function imageUrl(path: string | null, size: string): string | null {
  return path ? `${IMAGE_BASE}/${size}${path}` : null;
}

export function posterUrl(path: string | null, size: PosterSize = "w342"): string | null {
  return imageUrl(path, size);
}

export function backdropUrl(path: string | null, size: BackdropSize = "w1280"): string | null {
  return imageUrl(path, size);
}

// Photo of an actor.
export function profileUrl(path: string | null, size: ProfileSize = "w185"): string | null {
  return imageUrl(path, size);
}

// "2010-07-15" → "2010"
export function releaseYear(date: string | null): string | null {
  return date ? date.slice(0, 4) : null;
}

// 148 → "2h 28m", 45 → "45m"
export function formatRuntime(minutes: number | null): string | null {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h}h`, m && `${m}m`].filter(Boolean).join(" ");
}
