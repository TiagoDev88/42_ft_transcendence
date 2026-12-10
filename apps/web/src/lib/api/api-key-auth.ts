import "server-only";
import { prisma } from "@/lib/prisma";
import { hashApiKey } from "./api-keys";
import { checkRateLimit, rateLimitResponse, setRateLimitHeaders, type RateLimitResult } from "./rate-limit";

// Wraps a Public API route handler (#45, auth D-3). The caller sends its key in
// the `x-api-key` header; without a valid key it answers 401 and the handler
// never runs. Contract: docs/api/api_key_routes.md, "Using a key".

/** The header that carries the key (auth D-3). */
export const API_KEY_HEADER = "x-api-key";

/** Who is calling: the owner of the key, and which of their keys it is. */
export type ApiKeyOwner = {
  userId: string;
  apiKeyId: number;
};

/** A Public API handler: it gets the request, the key owner and the route context. */
export type ApiKeyHandler<C> = (req: Request, owner: ApiKeyOwner, ctx: C) => Promise<Response>;

/** Where the keys are read from. The app uses the database; the tests pass a fake one. */
export type ApiKeyStore = {
  /** The key whose hash is `keyHash`, or null. */
  findByHash(keyHash: string): Promise<{ id: number; userId: string } | null>;
  /** Saves when the key was last used (`lastUsedAt`). */
  markUsed(id: number, when: Date): Promise<void>;
};

const databaseStore: ApiKeyStore = {
  findByHash(keyHash) {
    return prisma.apiKey.findUnique({
      where: { keyHash },
      select: { id: true, userId: true },
    });
  },
  async markUsed(id, when) {
    // updateMany, not update: if the key is revoked between the two queries,
    // update would throw, updateMany just changes 0 rows.
    await prisma.apiKey.updateMany({ where: { id }, data: { lastUsedAt: when } });
  },
};

function unauthorized(message: string): Response {
  return Response.json({ errors: { "_": message } }, { status: 401 });
}

/**
 * The owner of the key in the request, or a 401 response. It only reads:
 * withApiKey saves `lastUsedAt` later, once the rate limit lets the request in.
 */
export async function authenticateApiKey(
  req: Request,
  store: ApiKeyStore = databaseStore,
): Promise<ApiKeyOwner | Response> {
  // Headers.get already trims spaces, so "   " arrives as "".
  const key = req.headers.get(API_KEY_HEADER);
  if (!key) {
    return unauthorized("Send your API key in the x-api-key header");
  }

  // Only the hash is stored (#44), so we hash what we got and look for that.
  const row = await store.findByHash(hashApiKey(key));
  if (!row) {
    return unauthorized("Invalid API key");
  }

  return { userId: row.userId, apiKeyId: row.id };
}

/**
 * Wraps a Public API route handler:
 *
 *   export const GET = withApiKey(async (req, owner) => { ... owner.userId ... });
 *
 * Every response, errors included, gets `Cache-Control: no-store`: it depends
 * on whose key it is. The session cookie is ignored here; only the key counts.
 *
 * `rateLimit` is the app's shared limiter; a test can pass its own, so the
 * requests of one test file do not use up another test's 60 per minute.
 */
export function withApiKey<C>(
  handler: ApiKeyHandler<C>,
  store: ApiKeyStore = databaseStore,
  rateLimit: (userId: string) => RateLimitResult = checkRateLimit,
) {
  return async (req: Request, ctx: C): Promise<Response> => {
    const result = await authenticateApiKey(req, store);

    let response: Response;
    if (result instanceof Response) {
      response = result;
    } else {
      // Rate limit (#46): the key is known, the handler has not run yet.
      // Counted per user, over all of their keys (D-3). Over 60 requests this
      // minute: 429, the handler never runs and lastUsedAt is not saved (a
      // refused request did not use the key).
      const limit = rateLimit(result.userId);
      if (limit.ok) {
        await store.markUsed(result.apiKeyId, new Date());
        response = await handler(req, result, ctx);
        setRateLimitHeaders(response.headers, limit);
      } else {
        response = rateLimitResponse(limit);
      }
    }

    response.headers.set("Cache-Control", "no-store");
    return response;
  };
}
