# Friends API

This is the proposed web API contract for the Friends system (#146), used by
the User interaction module (#17). The web service owns the database; routes
identify the caller from the session and never accept the caller's user ID.

`GET /api/friends/relationship/{username}` returns the relationship status
directly. `GET /api/users/{username}` also embeds the same shape as
`friendship` for the profile screen (`docs/api/profile_routes.md`).

## Conventions

- Every route requires a session. No session returns `401`.
- User IDs are UUIDs. Invalid IDs and invalid request bodies return `400`.
- Responses use camelCase and never include email addresses.
- Dates are ISO 8601 UTC strings.
- Errors use `{ "errors": { "<field>": "<message>" } }`; `"_"` is used when
  the error does not belong to a field.
- Unexpected server failures return `500` with a generic `"_"` error; database
  details are never sent to the client.
- After a database change, the route emits the corresponding realtime event
  through `emitEvent` (#145). A failed realtime delivery does not undo the
  saved change.

## Shared response shapes

```ts
type FriendProfile = {
  id: string;
  username: string;
  name: string;
  image: string | null;
};

type FriendRequestSummary = {
  requestId: number;
  user: FriendProfile;
  createdAt: string;
};

type FriendsResponse = {
  friends: FriendProfile[];
  receivedRequests: FriendRequestSummary[];
  sentRequests: FriendRequestSummary[];
};
```

In `receivedRequests`, `user` is the requester. In `sentRequests`, `user` is
the addressee.

## `GET /api/me/friends`

List my friends and pending requests.
This response is also consumed by the realtime service once per socket
handshake to build the initial presence recipient list. Realtime uses
`friends[].id`; changes to that field or its shape can break presence delivery.

- **Success:** `200 · FriendsResponse`
- **Ordering:** friends by username; requests newest first.
- **Errors:** `401`

```json
{
  "friends": [
    {
      "id": "22222222-2222-4222-8222-222222222222",
      "username": "maya",
      "name": "Maya",
      "image": null
    }
  ],
  "receivedRequests": [
    {
      "requestId": 12,
      "user": {
        "id": "33333333-3333-4333-8333-333333333333",
        "username": "sam",
        "name": "Sam",
        "image": null
      },
      "createdAt": "2026-11-25T20:02:00.000Z"
    }
  ],
  "sentRequests": []
}
```

## `POST /api/friends/requests`

Send a friend request. The body identifies the other user by exactly one of
`username` or `userId`.

```json
{ "username": "maya" }
```

or

```json
{ "userId": "22222222-2222-4222-8222-222222222222" }
```

- **New request:** `201 · { "status": "request_sent", "requestId": 12 }`
- **Reverse request already pending:** accept it and return
  `200 · { "status": "friends", "friend": FriendProfile }`
- **Errors:** `400` (invalid body or adding myself), `401`, `404` (unknown
  user), `409` (already friends or I already have a pending request), `429`
  (rate limit, from nginx)
- **Limit:** 10 requests per minute per session, with a burst of 10, set in
  nginx (#196, `docs/infra/README.md`). Over it: `429` with
  `{ "errors": { "_": "Too many requests. Try again in a minute." } }` and
  `Retry-After: 60`. Accept, decline and cancel are not limited.

The lookup in both directions and the create-or-accept operation must happen
in a serializable transaction, retrying serialization conflicts. This
prevents simultaneous requests from creating a duplicate friendship in the
opposite direction. Declining a request deletes its row, so the sender may
send a new request later.

After creating a pending request, emit `friend:request` to the addressee with
the request ID, requester profile, and creation time. If a reverse request
was pending, accepting it emits `friend:accepted` to both users instead.

## `POST /api/friends/requests/{requestId}/accept`

Accept a request I received.

- **Success:** `200 · { "status": "friends", "friend": FriendProfile }`
- **Errors:** `400` (invalid request ID), `401`, `403` (the request belongs to
  someone else), `404` (request does not exist), `409` (request is no longer
  pending)

Emit `friend:accepted` to both users. Each recipient gets the other user's
profile as `friend`. Realtime sends a `presence:update` snapshot to each
recipient for the new friend, based on the friend's authenticated Socket.IO
room, so the status is accurate rather than assumed.

## `POST /api/friends/requests/{requestId}/decline`

Decline a request I received. The pending row is deleted.

- **Success:** `204`, no body
- **Errors:** `400`, `401`, `403` (the request belongs to someone else), `404`,
  `409` (request is no longer pending)

There is no decline event in the shared event contract; the caller updates its
view from the HTTP response.

## `DELETE /api/friends/requests/{requestId}`

Cancel a request I sent.

- **Success:** `204`, no body
- **Errors:** `400`, `401`, `403` (the request belongs to someone else), `404`,
  `409` (request is no longer pending)

Only pending requests can be cancelled. There is no cancel event in the
shared event contract; the caller updates its view from the HTTP response.

## `DELETE /api/me/friends/{userId}`

Remove a friend. The friendship row is deleted.

- **Success:** `204`, no body
- **Errors:** `400` (invalid UUID or removing myself), `401`, `404` (the users
  are not friends)

Emit `friend:removed` to both users, with each recipient receiving the other
user's ID. Update presence so neither former friend receives future presence
updates from the other. Realtime sends one final `presence:update` snapshot
immediately before `friend:removed`, based on whether the other user's
authenticated Socket.IO room currently has a connected socket. Clients then
discard that user's presence when they process the removal.

## Relationship status

### `GET /api/friends/relationship/{username}`

Return the relationship status for the logged-in user and the username in the
path. The route requires a session and rejects checking a relationship with
yourself.

- **Success:** `200 · FriendRelationship`
- **Errors:** `400` (invalid username or username is me), `401`, `404`

`GET /api/users/{username}` uses the same relationship shape as
`UserProfile.friendship`:

| Status | Meaning | `requestId` |
|---|---|---|
| `none` | No friendship or pending request | `null` |
| `request_sent` | I sent a pending request | The request ID |
| `request_received` | The other user sent a pending request | The request ID |
| `friends` | We are friends | `null` |

These are API relationship values; the database enum remains `pending`,
`accepted`, or `declined`.

## Dependencies and implementation checks

- `Friendship` model and migration: #139 (complete; schema is maintained by
  Gabriela).
- Session and protected routes: #38 and #39.
- Shared input validation and error shape: #40.
- Realtime event delivery: #145.
- `getFriendIds(userId)` returns the IDs of accepted friends for presence,
  activity-feed and chat recipient selection.

With users A, B, and C:

1. A requests B; A sees the request in `sentRequests`, B in `receivedRequests`,
   and B receives `friend:request`.
2. B accepts; both see the relationship as `friends` and receive
   `friend:accepted`.
3. A requests B while B requests A at the same time; there is one friendship,
   not two rows.
4. A removes B; both lists stop showing the friendship and neither receives
   future presence updates from the other.
5. A tries to accept C's request or add themself; the route returns `403` or
   `400`, respectively.
