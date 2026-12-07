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
- **At most 5 keys per user.** The rate limit is counted per key (60 requests per minute, D-3), so without a cap a user could create keys to get around it.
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
| Error format | Auth D-2, #40 |
| Page layout | `screens.md`, *API keys*, agreed with Bruna in #154 |

## Depends on

- The `ApiKey` table (`apps/web/prisma/schema.prisma`, Gabriela).
