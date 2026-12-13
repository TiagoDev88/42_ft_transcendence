import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

// Login of the status page (#61): HTTP Basic, one admin account from .env
// (STATUS_PAGE_USER / STATUS_PAGE_PASSWORD), separate from the user
// accounts. Checked by proxy.ts for the page and by GET /api/status.
// HTTPS only (nginx redirects HTTP), so the credentials never travel in
// clear text.

export const STATUS_REALM = "JUNO status";

// sha256 gives 32 bytes for any input, so timingSafeEqual never throws and
// the length of the secret is not revealed (same as lib/internal-auth.ts).
function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** `user:password` from an `Authorization: Basic ...` header, or null. */
export function parseBasicAuth(header: string | null): { user: string; password: string } | null {
  if (!header) return null;
  const match = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header);
  if (!match) return null;
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  // RFC 7617: the user name cannot contain a colon; the password can.
  const colon = decoded.indexOf(":");
  if (colon < 0) return null;
  return { user: decoded.slice(0, colon), password: decoded.slice(colon + 1) };
}

/** The environment to read (STATUS_PAGE_USER, STATUS_PAGE_PASSWORD); the tests pass their own. */
export type StatusAuthEnv = Record<string, string | undefined>;

/** True when the header carries the status page credentials from .env. */
export function isStatusAuthorized(header: string | null, env: StatusAuthEnv = process.env): boolean {
  const expectedPassword = env.STATUS_PAGE_PASSWORD;
  if (!expectedPassword) {
    // Fail closed: without a password in .env, nobody gets in.
    console.error("status: STATUS_PAGE_PASSWORD is not set, the status page is locked");
    return false;
  }
  const expectedUser = env.STATUS_PAGE_USER || "admin";

  const credentials = parseBasicAuth(header);
  if (!credentials) return false;

  // Both comparisons run before the result is combined: the response time
  // does not tell whether the user name alone was right.
  const userOk = timingSafeEqual(sha256(credentials.user), sha256(expectedUser));
  const passwordOk = timingSafeEqual(sha256(credentials.password), sha256(expectedPassword));
  return userOk && passwordOk;
}

/** 401 that makes the browser show its login dialog. */
export function statusUnauthorized(): Response {
  return new Response("Authentication required\n", {
    status: 401,
    headers: {
      "WWW-Authenticate": `Basic realm="${STATUS_REALM}", charset="UTF-8"`,
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
