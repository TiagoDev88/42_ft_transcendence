import * as z from "zod";

// Rules for the API keys routes. Contract: docs/api/api_key_routes.md (#44).

const NAME_RULE = "Between 1 and 40 characters";

/** Max keys per user (auth D-3, #44). */
export const MAX_API_KEYS = 5;

/** Body of POST /api/me/api-keys. */
export const createApiKeySchema = z.object({
  name: z.string({ error: NAME_RULE }).trim().min(1, { error: NAME_RULE }).max(40, { error: NAME_RULE }),
});

/** {id} in DELETE /api/me/api-keys/{id}. It arrives as text. */
export const apiKeyIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, { error: "Invalid API key id" })
  .transform(Number)
  .pipe(z.int32().positive());

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

/** One key in GET /api/me/api-keys. Never the key or its hash. */
export type ApiKeySummary = {
  id: number;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
};

/** Response of POST: the summary plus the full key, shown once. */
export type CreatedApiKey = ApiKeySummary & { key: string };
