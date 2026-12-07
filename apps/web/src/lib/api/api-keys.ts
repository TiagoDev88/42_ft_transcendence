import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { MAX_API_KEYS, type ApiKeySummary, type CreatedApiKey } from "@juno/shared";
import { prisma } from "@/lib/prisma";

// Contract: docs/api/api_key_routes.md (#44).

const KEY_PREFIX = "juno_";
const PREFIX_LENGTH = KEY_PREFIX.length + 4; // "juno_" + 4 characters

// The columns we ever send to the browser. Never keyHash.
const SUMMARY_SELECT = {
  id: true,
  name: true,
  prefix: true,
  createdAt: true,
  lastUsedAt: true,
} as const;

/** SHA-256 of the key, in hex. #45 uses this same function to find a key. */
export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

// Prisma gives Date objects; the contract wants ISO strings.
function toSummary(row: { id: number; name: string; prefix: string; createdAt: Date; lastUsedAt: Date | null }): ApiKeySummary {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  };
}

/** My keys, newest first. */
export async function listApiKeys(userId: string): Promise<ApiKeySummary[]> {
  const rows = await prisma.apiKey.findMany({
    where: { userId },
    select: SUMMARY_SELECT,
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toSummary);
}

/**
 * Creates a key. null when I already have MAX_API_KEYS keys (the route answers 409).
 *
 * Count and create run in one transaction that first locks my User row
 * (SELECT ... FOR UPDATE). Without the lock, parallel requests all read the
 * same old count and all pass the check: 20 POSTs with 4 keys gave 24 keys,
 * which gets around the per-key rate limit (D-3). With it, a second request
 * waits until the first one commits, then counts again: the cap always holds.
 */
export async function createApiKey(userId: string, name: string): Promise<CreatedApiKey | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "user" WHERE id = ${userId}::uuid FOR UPDATE`;

    const count = await tx.apiKey.count({ where: { userId } });
    if (count >= MAX_API_KEYS) {
      return null;
    }

    const key = KEY_PREFIX + randomBytes(32).toString("base64url");
    const row = await tx.apiKey.create({
      data: {
        userId,
        name,
        prefix: key.slice(0, PREFIX_LENGTH),
        keyHash: hashApiKey(key),
      },
      select: SUMMARY_SELECT,
    });

    return { ...toSummary(row), key };
  });
}

/** Revokes one of MY keys. false when it does not exist or is someone else's (the route answers 404). */
export async function deleteApiKey(userId: string, id: number): Promise<boolean> {
  const { count } = await prisma.apiKey.deleteMany({
    where: { userId, id },
  });
  return count > 0;
}
