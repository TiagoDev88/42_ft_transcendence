import "server-only";
import { metrics } from "@/lib/metrics";
import { TmdbError, errorKindFromStatus } from "./errors";

// The only place in `web` that sends requests to TMDB (#172).
// Rules from docs/tmdb/using_tmdb.md: HTTPS, the token only in the
// Authorization header (section 3), always `language=en-US` and a timeout
// (section 6), errors mapped to our three kinds (section 11). Logs show the
// path and the status only: never the full URL, its parameters or the token.
// Every call is counted in the TMDB metrics of lib/metrics.ts (#65).

const BASE_URL = "https://api.themoviedb.org/3";
const TIMEOUT_MS = 5_000;

/** Query parameters of a TMDB request. `undefined` values are left out. */
export type TmdbParams = Record<string, string | number | undefined>;

/**
 * Sends a GET request to TMDB. Only `not_found` is not logged: a missing
 * movie is a normal answer.
 * @param path - The TMDB path without the base URL, e.g. "/movie/27205".
 * @param params - Query parameters; `language=en-US` is always added.
 * @returns TMDB's JSON body, typed as `T` by the caller.
 * @throws {@link TmdbError} `not_found` (404), `busy` (429) or `unavailable`
 * (any other status, timeout, no network, invalid JSON or no token).
 */
export async function tmdbGet<T>(path: string, params: TmdbParams = {}): Promise<T> {
  const token = readToken(path);
  const stopTimer = metrics.tmdbRequestDuration.startTimer();
  let response: Response;
  try {
    response = await fetch(buildUrl(path, params), {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    recordRequest(stopTimer, "error");
    console.error(`tmdb: no answer on ${path} (${error instanceof Error ? error.name : "unknown"})`);
    throw new TmdbError("unavailable", path, null);
  }
  recordRequest(stopTimer, String(response.status));

  if (!response.ok) {
    const kind = errorKindFromStatus(response.status);
    if (kind !== "not_found") {
      console.error(`tmdb: ${response.status} on ${path}`);
    }
    throw new TmdbError(kind, path, response.status);
  }

  try {
    return (await response.json()) as T;
  } catch {
    console.error(`tmdb: invalid JSON on ${path}`);
    throw new TmdbError("unavailable", path, response.status);
  }
}

/** The token from `.env`; without it, logs the problem and throws `unavailable`. */
function readToken(path: string): string {
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) {
    console.error("tmdb: TMDB_READ_ACCESS_TOKEN is not set");
    throw new TmdbError("unavailable", path, null);
  }
  return token;
}

/** `https://api.themoviedb.org/3<path>?language=en-US&<params>`. */
function buildUrl(path: string, params: TmdbParams): URL {
  const url = new URL(BASE_URL + path);
  url.searchParams.set("language", "en-US");
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  return url;
}

/** The function `startTimer()` returns: called once, it records the duration. */
type StopTimer = ReturnType<typeof metrics.tmdbRequestDuration.startTimer>;

/** Records one TMDB request: its duration and its status ("error" when no answer arrived). */
function recordRequest(stopTimer: StopTimer, status: string): void {
  stopTimer({ status });
  metrics.tmdbRequests.inc({ status });
}
