// TMDB images. The browser loads them straight from TMDB's image servers, as
// the Privacy Policy says: our server never proxies them (docs/tmdb/using_tmdb.md).
// TODO(#158): read secure_base_url from GET /configuration instead of this constant.
const IMAGE_BASE = "https://image.tmdb.org/t/p";

export type PosterSize = "w185" | "w342" | "w500";

export function posterUrl(path: string | null, size: PosterSize = "w342"): string | null {
  return path ? `${IMAGE_BASE}/${size}${path}` : null;
}

// "2010-07-15" → "2010"
export function releaseYear(date: string | null): string | null {
  return date ? date.slice(0, 4) : null;
}
