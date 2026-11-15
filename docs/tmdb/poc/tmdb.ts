// Minimal TMDB client for the proof of concept (issue #33).
// Server-side only: the token is read from the environment and sent in the
// Authorization header, so it never appears in a URL, a log or the browser.

const BASE_URL = 'https://api.themoviedb.org/3';

export type Params = Record<string, string | number | boolean | undefined>;

export class TmdbError extends Error {
  status: number;
  path: string;

  constructor(status: number, path: string, message: string) {
    super(`TMDB ${status} on ${path}: ${message}`);
    this.status = status;
    this.path = path;
  }
}

// Counts requests and time, to answer "how many calls does one action cost?".
export const stats = { requests: 0, totalMs: 0 };

export function resetStats(): void {
  stats.requests = 0;
  stats.totalMs = 0;
}

function getToken(): string {
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) {
    throw new Error(
      'TMDB_READ_ACCESS_TOKEN is not set. Add it to .env and run with --env-file=.env',
    );
  }
  return token;
}

export async function tmdbGet<T = any>(
  path: string,
  params: Params = {},
  token: string = getToken(),
): Promise<T> {
  const url = new URL(BASE_URL + path);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const start = performance.now();
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  stats.requests += 1;
  stats.totalMs += performance.now() - start;

  if (!response.ok) {
    // TMDB answers errors with { status_code, status_message }.
    const body = await response.json().catch(() => ({}));
    throw new TmdbError(response.status, path, body.status_message ?? response.statusText);
  }
  return (await response.json()) as T;
}
