import "server-only";
import { FORM_ERROR_KEY } from "@juno/shared";
import { headers } from "next/headers";
import { connection } from "next/server";

// GET on our own route handlers, from a server component, as the logged-in
// user (the browser's cookie goes with it). Used for what comes from TMDB:
// its cache (lib/tmdb-api/cached.ts) expires failures with revalidateTag,
// which Next.js allows in route handlers but not while rendering a page.
// The request stays inside the container: web listens on port 3000.

const ORIGIN = `http://127.0.0.1:${process.env.PORT ?? 3000}`;

export type InternalResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

export async function getInternal<T>(path: string): Promise<InternalResult<T>> {
  // Request time only (#28), like the session read: the answer is per user and
  // never cached, and fetch reads the clock (Date.now()), which Next.js reports
  // when it runs in the prefetch stage, as in the movie page's metadata.
  await connection();
  const cookie = (await headers()).get("cookie") ?? "";
  try {
    const response = await fetch(`${ORIGIN}${path}`, { headers: { cookie }, cache: "no-store" });
    const body = (await response.json().catch(() => null)) as (T & { errors?: Record<string, string> }) | null;
    if (response.ok && body) return { ok: true, data: body };
    // Our error format: the first message, "_" (no field) first.
    const errors = body?.errors ?? {};
    const message = errors[FORM_ERROR_KEY] ?? Object.values(errors)[0] ?? "Something went wrong";
    return { ok: false, status: response.status, message };
  } catch (error) {
    console.error(`Internal request to ${path} failed:`, error);
    return { ok: false, status: 503, message: "Something went wrong" };
  }
}
