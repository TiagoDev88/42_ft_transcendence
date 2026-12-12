# Web routes: profile and avatar

This is the proposed contract for the routes the website calls for user profiles, avatars and deleting the account (#109). It lets the frontend build the Profile and Edit profile screens with mocks while the backend is being built; it does not mean these routes are implemented yet. Implementation: #41 (edit profile), #42 (avatar), #43 (profile data and another user's lists), #167 (delete account), #173 (change password).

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
| **400** | Invalid field, file or query parameter, or a body that is not valid JSON (`"_": "Invalid JSON"`) | `{ "errors": { "bio": "At most 160 characters" } }` |
| **401** | No session | `{ "errors": { "_": "You need to log in" } }` |
| **404** | No user with this username | `{ "errors": { "username": "User not found" } }` |
| **409** | The new username belongs to someone else | `{ "errors": { "username": "Username already taken" } }` |
| **415** | A route with a JSON body called without `Content-Type: application/json` | `{ "errors": { "_": "Unsupported media type" } }` |
| **500** | A bug on our side | `{ "errors": { "_": "Something went wrong" } }` |

Errors never expose how the server works inside: no file path, stack trace or database message.

## Field rules

The same rules are used by the forms and by the route handlers, through the shared Zod schemas (D-2, #40).

| Field | Rule | Error message |
|---|---|---|
| `name` | Required, 1 to 50 characters after trimming the spaces at both ends. No control characters (line breaks, tabs…) and no bidi controls (`U+202A–202E`, `U+2066–2069`). At least one visible character (letter, digit, punctuation or symbol; `U+200B` alone is not enough). Emoji sequences joined with ZWJ (`U+200D`) are fine | `"Between 1 and 50 characters"`, `"Remove hidden or control characters"`, `"Use at least one visible character"` |
| `username` | 3 to 20 characters: lowercase letters `a-z`, digits `0-9` and `_` only | `"3 to 20 characters: a-z, 0-9 and _"` |
| `bio` | Optional, at most 160 characters after trimming the spaces at both ends. Line breaks (`\n`) are allowed; other control characters and bidi controls are not. A bio with nothing visible (empty, only spaces, line breaks or invisible characters) is stored as `null` | `"At most 160 characters"`, `"Remove hidden or control characters"` |
| `avatar` | A JPG, PNG or WebP image, at most 2 MB. The real file type is checked from the file's content, not from its name | `"Use a JPG, PNG or WebP image up to 2 MB"` |
| `currentPassword` | Required (only checked against the stored hash, like the login password) | `"Enter your password"` |
| `newPassword` | 8 to 128 characters, same rule as sign up | `"At least 8 characters"` |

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
    "friends": 5,
    "averageRating": 3.9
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
    "friends": 2,
    "averageRating": null
  },
  "friendship": null
}
```

- **`image`** is a path on our own site, used as it is in `<img src>`. `null` means no avatar: the frontend shows the default avatar (`docs/database/er_diagram_mvp.md`, rule 5).
- **`createdAt`** is the "member since" date.
- **`isMe`** is `true` on my own profile: the page shows "Edit profile" instead of the friend buttons.
- **`stats.lists`** has the number of movies in each of this user's lists; all four keys are always present, `0` when the list is empty.
- **`stats.averageRating`** is the average of this user's ratings (1 to 5), rounded to one decimal, e.g. `3.9`. `null` when they have rated nothing.
- **`friendship`** is the relation between me and this user, and drives the friend button on the Profile page. It is `null` on my own profile.

| `friendship.status` | Meaning | Button | `requestId` |
|---|---|---|---|
| `none` | No relation | Add friend | `null` |
| `request_sent` | I sent a request, still pending | Request sent | the request's id |
| `request_received` | This user sent me a request, still pending | Accept · Decline | the request's id, the same as in the `friend:request` event |
| `friends` | We are friends | Friends ▾ Remove | `null` |

The friend actions themselves (send, accept, decline, remove) belong to the User interaction module (#17). Edgar, who owns that module, confirmed these status names in #109.
The Friends API routes and event behavior are documented in
[`docs/social/friends_api.md`](../social/friends_api.md).

The online status is not part of this route: it comes from the socket (`presence:update`, `docs/realtime/events.md`).

### `GET /api/users/{username}/lists/{status}`

The movies in one of this user's lists, for the four list tabs of the Profile page. Any logged-in user can see any user's lists and ratings (Privacy Policy, #26).

- **Type:** route handler
- **Name / path:** `GET /api/users/{username}/lists/{status}?page=`
- **Input:** `username` and `status` in the path · `page` (optional, default 1)
- **Output (success):** 200 · `Paginated<ListItem>`, 20 per page, last change first
- **Errors:** 400 (`status`, `page`) · 401 · 404 (`username`)
- **Shared type:** `Paginated<ListItem>` (`docs/api/web_routes.md`, #161)
- **Ready on:** Sprint 3 (#43)

```json
{
  "page": 1,
  "totalPages": 2,
  "totalResults": 40,
  "results": [
    {
      "tmdbId": 915935,
      "title": "Anatomy of a Fall",
      "posterPath": "/kQs6keheMwCxJxrzV83VUwFtHkB.jpg",
      "releaseDate": "2023-08-23",
      "genreIds": [80, 18, 9648],
      "runtimeMinutes": 151,
      "status": "watched",
      "watchedAt": "2026-11-21T21:40:00.000Z",
      "updatedAt": "2026-11-21T21:40:00.000Z",
      "myRating": 4
    }
  ]
}
```

- Same shape and order as `GET /api/me/lists/{status}` (#161), so the frontend reuses the same MovieCard. Search, genre and sort stay on my own lists only.
- **In this route, `myRating` is the rating of the list's owner**, not mine: the Profile page shows *their* stars. My own rating of a movie is on the movie page (`GET /api/catalog/movies/{tmdbId}`).
- On my own username it gives the same movies as `GET /api/me/lists/{status}`.

---

## Edit profile

### `PATCH /api/me/profile`

Change my display name, username or bio. Only the fields sent are changed.

- **Type:** route handler
- **Name / path:** `PATCH /api/me/profile`
- **Input:** JSON body, every field optional: `name`, `username`, `bio` (rules above). `bio: null`, `""` or only spaces removes the bio. Other fields (such as `email`) are ignored
- **Output (success):** 200 · `UserProfile` (my profile after the change)
- **Errors:** 400 (`name`, `username`, `bio`, or a body that is not valid JSON: `"_": "Invalid JSON"`) · 401 · 409 (`username`) · 415 (body sent without `Content-Type: application/json`: `"_": "Unsupported media type"`) · 500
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

- Each upload gets a new random file name, so browsers never show a cached old avatar. The previous file is deleted once the new path is saved.
- The file is stored as uploaded (no resizing or conversion) in a Docker volume, outside the code folder (`AVATAR_DIR`), and served by our site over HTTPS at `GET /avatars/<uuid>.<ext>`: our own route handler, which only reads names of that exact shape (#42).
- A file with a valid name but another content (e.g. `photo.png` that is really a PDF) answers 400.
- **Better Auth's own `/api/auth/update-user` is disabled** (404): `image`, `name` and `username` only change through these routes and `PATCH /api/me/profile`, with their rules. Otherwise a user could set `image` to another user's file and delete it with `DELETE /api/me/avatar`.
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

## Change password

### `PUT /api/me/password`

Change my password from Edit profile (asked by Bruna in #165 and #163; the Terms say the user can change it).

- **Type:** route handler. It calls Better Auth's `changePassword`, so the errors follow D-2 like every other route
- **Name / path:** `PUT /api/me/password`
- **Input:** `ChangePasswordInput`, `{ "currentPassword": "...", "newPassword": "..." }`. The form also has `confirmPassword`, checked in the browser only (`changePasswordFormSchema`, same as sign up)
- **Output (success):** 204, no body
- **Errors:** 400 (invalid field, wrong current password, or a body that is not valid JSON: `"_": "Invalid JSON"`), 401 (no session), 415 (body sent without `Content-Type: application/json`: `"_": "Unsupported media type"`), 429 (more than 5 tries in a minute, with `Retry-After`), 500
- **Limit:** 5 tries per minute per user, counted together with Link 42 and before the password is checked, so a stolen session cookie cannot guess the current password (auth D-1, "Limits on password guessing"). Over it: 429, `{ "errors": { "_": "Too many requests: the limit is 5 per minute. Try again in N seconds." } }`
- **Better Auth's own `/api/auth/change-password` is disabled** (404), so the password only changes through this route and its Zod validation
- **Shared type:** `ChangePasswordInput`, `ChangePasswordFormInput`
- **Ready on:** Sprint 3 (#173)

- **Wrong current password:** 400 under the field, `{ "errors": { "currentPassword": "Current password is incorrect" } }`. Not 401: on this route 401 still means "no session", so the frontend can send the user to `/login` without confusing the two.
- **My other sessions are logged out** (other browsers and devices); the session I am using stays, so I am not sent to the login page. Sockets already open elsewhere stay until they reconnect (D-4).
- The new password is hashed the same way as at sign up (D-1). Nothing else of the account changes.
- OAuth users (bonus, #124) have no password: the section is hidden for them (`getLoginMethods(userId).password` is `false`, #128) and the route answers 400 with `{ "errors": { "_": "This account signs in with 42 and has no password" } }` (#126).

---

## Link 42

### `POST /api/me/link-42`

Link my 42 account to my JUNO account from Edit profile (bonus, #128, auth D-5). After that I can log in with my password or with 42, and it is the same user.

- **Type:** route handler. It checks the password with Better Auth's `verifyPassword`, then starts the 42 login with `linkSocialAccount`
- **Name / path:** `POST /api/me/link-42`
- **Input:** `{ "currentPassword": "..." }` (same rule as in Change password)
- **Output (success):** 200, `{ "url": "https://api.intra.42.fr/oauth/authorize?..." }`. The page sends the browser to `url`; after the 42 login, 42 comes back to `GET /api/auth/callback/intra42`, and Better Auth sends the browser to `/settings/profile`
- **Errors:** 400 (invalid field, wrong password, or invalid JSON), 401 (no session), 404 (`"_": "Sign in with 42 is not set up on this server"`), 415 (not `application/json`), 429 (more than 5 tries in a minute, counted together with Change password, with `Retry-After`), 500
- **Better Auth's own `/api/auth/link-social` is closed** (404): it only checks the session, so a stolen session cookie could link someone else's 42 account (#227 review).
- **Ready on:** #128 (OAuth bonus)

- **Wrong password:** 400 under the field, `{ "errors": { "currentPassword": "Current password is incorrect" } }`, like Change password. A user who only signs in with 42 has no password and gets the same answer; they already have 42 linked, so the page does not show the button.
- **When to show "Link 42":** `getLoginMethods(userId)` (`lib/api/login-methods.ts`): `password` is `true`, `intra42` is `false` and `intra42Available` is `true`.
- **When the link fails,** the browser ends on `/settings/profile?error=...`. Map the code to a fixed message, never show it raw:
  - `account_already_linked_to_different_user`: this 42 account is linked to another JUNO user.
  - anything else: "Could not link 42, try again".
- Nothing else of the user changes (name, username, image). No unlink for now.

---

## Delete account

### `DELETE /api/me`

Delete my account and everything that belongs to it, at once and for good, as the Privacy Policy promises (#26). The button and the confirm Modal are in Edit profile (#98).

- **Type:** route handler
- **Name / path:** `DELETE /api/me`
- **Input:** none (the user is the one of the session cookie)
- **Output (success):** 204, no body. The session cookie is cleared
- **Errors:** 401
- **Shared type:** none
- **Ready on:** Sprint 3 (#167)

- Deleting the `User` row deletes their sessions, accounts, lists, ratings, API keys, friendships and messages (`onDelete: Cascade`, `docs/database/er_diagram_mvp.md`, *Deleting a user*). The avatar file is not in the database; this route deletes it from the volume too, after the database delete (#42).
- After the 204, the frontend sends the user to `/login`, logged out (`screens.md`, *Edit profile*).
- Sockets already open for this user stay open until they reconnect; then `GET /internal/session` answers 401 (D-4) and the socket is refused.
- No password is asked again: users who sign in with OAuth (bonus, #124) have none, so the confirm Modal is the guard. The route only answers to `DELETE`, and the session cookie is `sameSite=lax`, so another site cannot trigger it.
- Implementation detail for #167: our own route handler, or Better Auth's `deleteUser` behind it; either way the contract is this one.

---

## Shared types

Exported from `@juno/shared` (`packages/shared/src/users.ts`), used by the backend and the frontend:

| Type | Used by |
|---|---|
| `UserProfile` | `GET /api/users/{username}`, `PATCH /api/me/profile` |
| `FriendRelationship` | `UserProfile.friendship`. Defined in `friends.ts` (#176), not in `users.ts`. Not to be confused with the Prisma enum `FriendshipStatus` (`pending`, `accepted`, `declined`) |
| `UpdateProfileInput` | `PATCH /api/me/profile` body |
| `AvatarResponse` | `PUT` and `DELETE /api/me/avatar` |
| `ChangePasswordInput` | `PUT /api/me/password` body. `ChangePasswordFormInput` adds `confirmPassword` for the form. In `auth.ts`, next to the sign up schemas |
| `Paginated<ListItem>` | `GET /api/users/{username}/lists/{status}`. Defined in `http.ts` and `lists.ts` (#161), not in `users.ts` |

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
| `friendship.status` names | Confirmed by Edgar in #109 |
| Any user can see another user's lists and ratings | `product_features.md` (3.1), Privacy Policy (#26), #163 |
| Delete account deletes everything, at once | Privacy Policy (#26), `er_diagram_mvp.md` (*Deleting a user*), #163 |
| Change password, other sessions logged out | Terms of Service (#165), Bruna in #163 |

## Depends on

- `bio String?` on `User` (asked of Gabriela in #154; schema tasks #136 to #139).
- The Docker volume for avatars (Gabriel, #42).
- `ListItem` and `Paginated<T>` from #161.
