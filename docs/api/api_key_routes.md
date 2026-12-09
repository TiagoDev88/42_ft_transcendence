# Web routes: API keys

This is the contract for the routes the website calls to manage my API keys, on the **API keys** page (`/settings/api-keys`). Implementation: #44.

These routes use the **session cookie**, like every `/api/me/...` route. They create, list and revoke keys. The Public API that *uses* a key, in the `x-api-key` header, is a different set of routes (#45 to #48, auth D-3).

Screen: `docs/frontend/screens.md`, section *API keys* `/settings/api-keys`. Decisions: `docs/auth/decisions.md`, D-3 (#35).

The values in the examples are illustrative.

## Conventions

The same as `docs/api/profile_routes.md`:

- **Every route needs a session.** The keys are the ones of the logged-in user.
- **Our names, in camelCase.** **Every field is always present**; `null` when there is no value.
- **Dates are ISO 8601 UTC strings**, e.g. `"2026-12-07T18:00:00.000Z"`.
- **Every response has `Cache-Control: no-store`**: it depends on who is logged in.

## Errors

Same body as every route (D-2): `{ "errors": { "<field>": "<message>" } }`, with `"_"` for errors that belong to no field.

| Code | When | Example body |
|---|---|---|
| **400** | Invalid name, invalid key id in the path, or a body that is not JSON | `{ "errors": { "name": "Between 1 and 40 characters" } }` |
| **401** | No session | `{ "errors": { "_": "You need to log in" } }` |
| **404** | No key with this id among **my** keys | `{ "errors": { "id": "API key not found" } }` |
| **409** | I already have 5 keys | `{ "errors": { "_": "Revoke a key to create a new one" } }` |
| **415** | The body is not `application/json` | `{ "errors": { "_": "Unsupported media type" } }` |
| **500** | A bug on our side | `{ "errors": { "_": "Something went wrong" } }` |

## Field rules

| Field | Rule | Error message |
|---|---|---|
| `name` | Required, 1 to 40 characters after trimming the spaces at both ends | `"Between 1 and 40 characters"` |
| `id` (path) | A positive whole number | `"Invalid API key id"` |

## The key

- The key is `juno_` followed by 32 random bytes in base64url, e.g. `juno_8f3kQ2...` (48 characters in total). It is made with `crypto.randomBytes`, never `Math.random()`.
- **Only its SHA-256 hash is stored** (`ApiKey.keyHash`, unique). The full key is in one response only: the one that creates it. It cannot be shown again; a user who loses it revokes it and creates a new one.
- **`prefix`** is the first 9 characters (`juno_8f3k`). It is stored so the page can show which key is which, and it is too short to guess the key.
- **At most 5 keys per user**, to keep the list tidy and make old keys easy to clean up. The rate limit is per user (60 requests per minute over all their keys, D-3), so more keys would not give more requests.
- **Revoking deletes the row** (D-3). The key stops working on the next request.

---

## `GET /api/me/api-keys`

List my keys, newest first.

- **Type:** route handler
- **Name / path:** `GET /api/me/api-keys`
- **Input:** none
- **Output (success):** 200 · `ApiKeySummary[]` (an empty array if I have none)
- **Errors:** 401
- **Shared type:** `ApiKeySummary`
- **Ready on:** Sprint 3 (#44)

```json
[
  {
    "id": 12,
    "name": "My script",
    "prefix": "juno_8f3k",
    "createdAt": "2026-12-07T18:00:00.000Z",
    "lastUsedAt": null
  }
]
```

- The full key and its hash are **never** in this response.
- `lastUsedAt` is `null` until the key is used. The API key middleware updates it (#45).

## `POST /api/me/api-keys`

Create a key.

- **Type:** route handler
- **Name / path:** `POST /api/me/api-keys`
- **Input:** JSON body `CreateApiKeyInput`, `{ "name": "My script" }`
- **Output (success):** 201 · `CreatedApiKey` (`ApiKeySummary` plus `key`)
- **Errors:** 400 (`name`, or `"_"` for a body that is not JSON) · 401 · 409 · 415
- **Shared type:** `CreateApiKeyInput` (body), `CreatedApiKey` (response)
- **Ready on:** Sprint 3 (#44)

```json
{
  "id": 12,
  "name": "My script",
  "prefix": "juno_8f3k",
  "createdAt": "2026-12-07T18:00:00.000Z",
  "lastUsedAt": null,
  "key": "juno_8f3k…"
}
```

- **`key` is only in this response.** The page shows it once, in a Modal that closes only with "I've copied it" (`screens.md`).
- Two keys may have the same name. The prefix tells them apart.

## `DELETE /api/me/api-keys/{id}`

Revoke one of my keys.

- **Type:** route handler
- **Name / path:** `DELETE /api/me/api-keys/{id}`
- **Input:** `id` in the path
- **Output (success):** 204, no body
- **Errors:** 400 (`id`) · 401 · 404 (`id`)
- **Shared type:** none
- **Ready on:** Sprint 3 (#44)

- A key that belongs to **another user answers 404**, the same as a key that does not exist. A 403 would tell the caller that the key exists.
- Revoking the same key twice answers 404 the second time: the row is already gone.

---

## Using a key

The Public API routes (`/api/lists/...` and `/api/movies/...`, auth D-3, #47, #48; contract: `docs/api/public_api_routes.md`) do not use the session cookie. The caller sends the key in a header, and the route answers with the data of the key's owner. Implementation: #45, `apps/web/src/lib/api/api-key-auth.ts`.

```bash
curl --cacert juno.pem -H "x-api-key: juno_8f3k…" https://localhost:8443/api/lists/watching
```

- **Header:** `x-api-key`, the full key (`juno_…`). The name is not case-sensitive.
- **Only the key counts.** A session cookie sent with the request is ignored: without a valid key the answer is 401, even for a logged-in user.
- **How it is checked.** The key is hashed with SHA-256 (`hashApiKey`, the same function that stored it) and the hash is looked up in `ApiKey.keyHash`. The key itself is never stored or logged.
- **The request belongs to the key's owner.** The route handler gets `{ userId, apiKeyId }` and reads or changes only that user's data (D-3).
- **`lastUsedAt` is set to now** on every request with a valid key that is not over the rate limit. It is what `GET /api/me/api-keys` shows.
- **A revoked key answers 401** on the next request: its row is gone.
- **Every response has `Cache-Control: no-store`**, errors included: it depends on whose key it is.
- **Rate limit:** 60 requests per minute per user, then 429 (D-3, #46). All of the user's keys share the same 60: two keys used at the same time get 60 together, not 60 each. The minute starts with the user's first request; refused requests do not count. Every answer to a valid key (the route's own answer, 2xx or 4xx, and the 429) carries `X-RateLimit-Limit` (60), `X-RateLimit-Remaining` (requests left this minute) and `X-RateLimit-Reset` (Unix time, in seconds, when the minute ends).

### Errors

Same body as every route (D-2).

| Code | When | Body |
|---|---|---|
| **401** | No `x-api-key` header, or it is empty | `{ "errors": { "_": "Send your API key in the x-api-key header" } }` |
| **401** | The key does not exist (wrong, or revoked) | `{ "errors": { "_": "Invalid API key" } }` |
| **429** | The key's owner made 60 requests this minute, with this key or any other of their keys. The route does not run and `lastUsedAt` is not updated. Header `Retry-After`: seconds until the minute ends (at least 1), plus the `X-RateLimit-*` headers above | `{ "errors": { "_": "Too many requests: the limit is 60 per minute. Try again in 23 seconds." } }` (the number is the same as `Retry-After`; "1 second" when it is 1) |

A wrong key and a revoked key give the same answer, so a caller cannot tell whether a key ever existed.

### For route authors

Wrap the handler in `withApiKey()`. Without a valid key it answers 401 and the handler never runs, so there is no check to forget. It works like `withUser()` (`docs/auth/protecting_routes.md`), with the key owner instead of the session user.

```ts
import { withApiKey } from "@/lib/api/api-key-auth";

export const GET = withApiKey(async (req, owner) => {
  // owner.userId: whose data to return. owner.apiKeyId: which key was used.
  return Response.json({ userId: owner.userId });
});
```

With dynamic params, type the context as the third argument, as with `withUser()`.

---

## Shared types

Exported from `@juno/shared` (`packages/shared/src/api-keys.ts`):

| Type | Used by |
|---|---|
| `ApiKeySummary` | `GET /api/me/api-keys` |
| `CreateApiKeyInput` | `POST /api/me/api-keys` body (`createApiKeySchema`) |
| `CreatedApiKey` | `POST /api/me/api-keys` response |

## Where each rule comes from

| Rule | Source |
|---|---|
| Shown once, only the hash stored, revoking deletes the row | Auth D-3, #35 |
| At most 5 keys, name 1 to 40 characters, Modal closes only with the button | Tiago, #44 (2026-12-07) |
| Key in `x-api-key`, 401 without a valid key, the request belongs to the key owner | Auth D-3, #35 |
| Same 401 for a wrong and a revoked key, `lastUsedAt` set on every request | #45 (2026-12-07) |
| Error format | Auth D-2, #40 |
| Page layout | `screens.md`, *API keys*, agreed with Bruna in #154 |

## Depends on

- The `ApiKey` table (`apps/web/prisma/schema.prisma`, Gabriela).
