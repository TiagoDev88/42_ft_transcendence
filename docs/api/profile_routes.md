# Web routes: profile and avatar

This is the proposed contract for the routes the website calls for user profiles and avatars (#109). It lets the frontend build the Profile and Edit profile screens with mocks while the backend is being built; it does not mean these routes are implemented yet. Implementation: #41 (edit profile), #42 (avatar), #43 (profile data).

Screens: `docs/frontend/screens.md`, sections *Profile* `/users/[username]` and *Edit profile* `/settings/profile`. Registration, login and the session data are not here: they use the Better Auth client (`docs/auth/decisions.md`, D-1 and D-4).

The values in the examples are illustrative.

## Conventions

The same as the catalog, lists and ratings routes (`docs/api/web_routes.md`, PR #161):

- **Every route needs a session.** The user is the one of the session cookie.
- **`/api/me/...`** means "the logged-in user". Another user is identified by their **username** in the path, as in the page URL `/users/[username]`.
- **Our names, in camelCase.** **Every field is always present**; `null` when there is no value.
- **Dates are ISO 8601 UTC strings**, e.g. `"2026-11-20T18:00:00.000Z"`.
- **List statuses:** `to_be_watched`, `watching`, `watched`, `dropped`.

## Errors

Every error has the same body, one message per field (D-2, #40):

```json
{ "errors": { "username": "Username already taken" } }
```

Errors that belong to no field use the key `"_"` (`docs/auth/decisions.md`, D-2): `{ "errors": { "_": "You need to log in" } }`.

| Code | When | Example body |
|---|---|---|
| **400** | Invalid field or file | `{ "errors": { "bio": "At most 160 characters" } }` |
| **401** | No session | `{ "errors": { "_": "You need to log in" } }` |
| **404** | No user with this username | `{ "errors": { "username": "User not found" } }` |
| **409** | The new username belongs to someone else | `{ "errors": { "username": "Username already taken" } }` |
| **500** | A bug on our side | `{ "errors": { "_": "Something went wrong" } }` |

Errors never expose how the server works inside: no file path, stack trace or database message.

## Field rules

The same rules are used by the forms and by the route handlers, through the shared Zod schemas (D-2, #40).

| Field | Rule | Error message |
|---|---|---|
| `name` | Required, 1 to 50 characters after trimming the spaces at both ends | `"Between 1 and 50 characters"` |
| `username` | 3 to 20 characters: lowercase letters `a-z`, digits `0-9` and `_` only | `"3 to 20 characters: a-z, 0-9 and _"` |
| `bio` | Optional, at most 160 characters. An empty bio is stored as `null` | `"At most 160 characters"` |
| `avatar` | A JPG, PNG or WebP image, at most 2 MB. The real file type is checked from the file's content, not from its name | `"Use a JPG, PNG or WebP image up to 2 MB"` |

The `email` is never shown and cannot be changed in JUNO.

---

## Profile

### `GET /api/users/{username}`

The profile of any user, including my own. It feeds the Profile page (`/users/[username]`) and pre-fills the Edit profile form.

- **Type:** route handler
- **Name / path:** `GET /api/users/{username}`
- **Input:** `username` in the path
- **Output (success):** 200 · `UserProfile`
- **Errors:** 401 · 404 (`username`)
- **Shared type:** `UserProfile`
- **Ready on:** Sprint 3 (#43)

Another user's profile, who sent me a friend request:

```json
{
  "id": "11111111-1111-4111-8111-111111111111",
  "username": "maya",
  "name": "Maya",
  "image": "/avatars/9b1f6e2a-4c3d-4e5f-8a7b-1c2d3e4f5a6b.webp",
  "bio": "Sci-fi first, popcorn second.",
  "createdAt": "2026-11-20T18:00:00.000Z",
  "isMe": false,
  "stats": {
    "lists": { "to_be_watched": 12, "watching": 2, "watched": 40, "dropped": 1 },
    "friends": 5
  },
  "friendship": { "status": "request_received", "requestId": 12 }
}
```

My own profile:

```json
{
  "id": "3f2a9c1e-7b4d-4c2a-9e1f-5a6b7c8d9e0f",
  "username": "tiago",
  "name": "Tiago",
  "image": null,
  "bio": null,
  "createdAt": "2026-11-18T10:30:00.000Z",
  "isMe": true,
  "stats": {
    "lists": { "to_be_watched": 3, "watching": 0, "watched": 7, "dropped": 0 },
    "friends": 2
  },
  "friendship": null
}
```

- **`image`** is a path on our own site, used as it is in `<img src>`. `null` means no avatar: the frontend shows the default avatar (`docs/database/er_diagram_mvp.md`, rule 5).
- **`createdAt`** is the "member since" date.
- **`isMe`** is `true` on my own profile: the page shows "Edit profile" instead of the friend buttons.
- **`stats.lists`** has the number of movies in each of my lists; all four keys are always present, `0` when the list is empty.
- **`friendship`** is the relation between me and this user, and drives the friend button on the Profile page. It is `null` on my own profile.

| `friendship.status` | Meaning | Button | `requestId` |
|---|---|---|---|
| `none` | No relation | Add friend | `null` |
| `request_sent` | I sent a request, still pending | Request sent | the request's id |
| `request_received` | This user sent me a request, still pending | Accept · Decline | the request's id, the same as in the `friend:request` event |
| `friends` | We are friends | Friends ▾ Remove | `null` |

The friend actions themselves (send, accept, decline, remove) belong to the User interaction module (#17); the status names are to be confirmed with Edgar.

The online status is not part of this route: it comes from the socket (`presence:update`, `docs/realtime/events.md`).

---

## Edit profile

### `PATCH /api/me/profile`

Change my display name, username or bio. Only the fields sent are changed.

- **Type:** route handler
- **Name / path:** `PATCH /api/me/profile`
- **Input:** JSON body, every field optional: `name`, `username`, `bio` (rules above). `bio: null` or `""` removes the bio
- **Output (success):** 200 · `UserProfile` (my profile after the change)
- **Errors:** 400 (`name`, `username`, `bio`) · 401 · 409 (`username`)
- **Shared type:** `UpdateProfileInput` (body), `UserProfile` (response)
- **Ready on:** Sprint 3 (#41)

```json
{
  "name": "Tiago Monteiro",
  "username": "tiago_m",
  "bio": "Watching everything Villeneuve makes."
}
```

- An empty body `{}` changes nothing and answers 200 with my profile.
- Sending my current username is not a conflict.
- Changing the username changes my profile URL: after a 200, the frontend goes to `/users/{new username}`.
- The realtime service keeps the old username on sockets that are already open, until they reconnect (D-4).

Several invalid fields give several keys:

```json
{ "errors": { "name": "Between 1 and 50 characters", "bio": "At most 160 characters" } }
```

---

## Avatar

### `PUT /api/me/avatar`

Upload or replace my avatar.

- **Type:** route handler (not a Server Action: Next.js limits Server Action bodies to 1 MB by default)
- **Name / path:** `PUT /api/me/avatar`
- **Input:** `multipart/form-data` with one file in the field `avatar`. JPG, PNG or WebP, at most 2 MB
- **Output (success):** 200 · `{ "image": string }`
- **Errors:** 400 (`avatar`) · 401
- **Shared type:** `AvatarResponse`
- **Ready on:** Sprint 3 (#42)

```json
{ "image": "/avatars/9b1f6e2a-4c3d-4e5f-8a7b-1c2d3e4f5a6b.webp" }
```

- Each upload gets a new random file name, so browsers never show a cached old avatar. The previous file is deleted.
- The file is stored in a Docker volume, outside the code folder, and served by our site over HTTPS (#42).
- A file with a valid name but another content (e.g. `photo.png` that is really a PDF) answers 400.
- The upload limit in nginx is 5 MB (`docs/infra/README.md`), above our 2 MB, so the 400 always comes from our route with the message above.

### `DELETE /api/me/avatar`

Remove my avatar and go back to the default one.

- **Type:** route handler
- **Name / path:** `DELETE /api/me/avatar`
- **Input:** none
- **Output (success):** 200 · `{ "image": null }`
- **Errors:** 401
- **Shared type:** `AvatarResponse`
- **Ready on:** Sprint 3 (#42)

```json
{ "image": null }
```

If I have no avatar, the answer is the same 200: removing twice is not an error.

---

## Shared types

Exported from `@juno/shared` (`packages/shared/src/users.ts`), used by the backend and the frontend:

| Type | Used by |
|---|---|
| `UserProfile` | `GET /api/users/{username}`, `PATCH /api/me/profile` |
| `FriendshipStatus` | `UserProfile.friendship.status` |
| `UpdateProfileInput` | `PATCH /api/me/profile` body |
| `AvatarResponse` | `PUT` and `DELETE /api/me/avatar` |

## Where each rule comes from

| Rule | Source |
|---|---|
| Error format, one message per field; `"_"` for errors with no field | Auth D-2, frontend D-6, #40, #154, #161 |
| 409 under the field when the username is taken | #154, #41 |
| `bio` optional, at most 160 characters | `screens.md` (Edit profile), #154 |
| Avatar: JPG, PNG or WebP, at most 2 MB, real type checked | #42, #154 |
| `image` is `null` without an avatar, default avatar on the frontend | `er_diagram_mvp.md`, rule 5 |
| Email never shown to other users | #43 |
| Username length 3 to 20 | Auth D-2 (`signUpSchema`) |
| Online status from the socket | `docs/realtime/events.md` (`presence:update`) |

## Depends on

- `bio String?` on `User` (asked of Gabriela in #154; schema tasks #136 to #139).
- The Docker volume for avatars (Gabriel, #42).
- The `Friendship` status names, to confirm with Edgar (#17).
