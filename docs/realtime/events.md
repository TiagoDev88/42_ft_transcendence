# Real-time server-to-client events

This is the shared event contract for the Real-Time Social Hub. The event
payloads are exported as `ServerToClientEvents` from `@juno/shared`; the
internal event endpoint validates them with the shared Zod schema. Producers
and screens can be implemented independently against these shapes.

The shared TypeScript payloads and Socket.IO event map are exported from
`@juno/shared` as `ServerToClientEvents`. Event names use `domain:action`.
All user IDs are UUID strings; timestamps are UTC ISO 8601 strings. Movie IDs
are TMDB IDs. `image` and `posterPath` are nullable paths, not full URLs.

Notifications (bonus #142) have their own section below: what creates,
updates and deletes them, their routes and their three events.

These are server-to-client events only. In particular, messages are submitted
to `web` over HTTP, not via the PoC's `chat:send` socket event. Only `web`
writes to the database; it emits after a successful save, and `realtime`
delivers to the intended users. Sockets must be authenticated before receiving
private events.

## Internal event delivery

After saving an action, `web` sends the event to
`POST http://realtime:4000/internal/events` with the shared
`INTERNAL_API_SECRET` in the `x-internal-api-secret` header. The JSON body is:

```json
{
  "type": "presence:update",
  "payload": {
    "userId": "11111111-1111-4111-8111-111111111111",
    "online": true
  },
  "recipients": ["22222222-2222-4222-8222-222222222222"]
}
```

The endpoint returns **204** after dispatch, **400** for an invalid event, or
**401** for a missing or incorrect secret. It accepts JSON bodies up to 16 KiB.
Recipients are user IDs; realtime emits once to their `user:<id>` rooms.
`session:ready` is emitted locally by realtime and is not accepted here.

The realtime tests include Socket.IO clients for two friends, a non-friend and
multiple tabs. They check that activity and chat events reach only the
requested rooms and that duplicate recipients do not duplicate delivery.
The test supplies recipients directly; it does not verify how web chooses
friends or replace the end-to-end demo over `wss://` (#120).

## `session:ready`

Sent to the newly connected socket after its session is validated.

```json
{
  "userId": "11111111-1111-4111-8111-111111111111",
  "username": "maya",
  "name": "Maya"
}
```

## `presence:update`

Sent to the user's friends when the user becomes online or offline. Online
means at least one authenticated socket is connected; emit offline only after
the last socket disconnects. This event describes changes, not an initial
presence snapshot, except for the snapshot sent to a newly connected user and
the one-time snapshot sent on friendship acceptance or removal. The new
connection's friend list is loaded through the existing authenticated
`GET /api/me/friends` route; acceptance and removal events update the in-memory
friend list while sockets are connected. Snapshots report the friend's current
presence, including the short disconnect grace period. On removal, the final
snapshot precedes `friend:removed`; no later presence updates are sent to that
former friend.

The friendship list is loaded between session validation and presence
connection. If friendship acceptance or removal occurs during that window,
the next connection refreshes the list and reconciles it; the handshake does
not merge stale and newly fetched lists.

The realtime service counts authenticated sockets per user. A user stays
online while any socket is connected; after the last socket disconnects, the
service waits four seconds before notifying friends. A reconnect during that
period cancels the offline transition.

```json
{
  "userId": "11111111-1111-4111-8111-111111111111",
  "online": true
}
```

## `activity:new`

Sent to the actor's friends after a movie is added to or moved between lists,
marked as watched, or rated. A removal does not produce an activity event.
History and catch-up return the same shape. `id` is stable for the saved
version of the row, so clients can deduplicate live events against history.
For example, use `tracking:<row-id>:<updatedAt>` or
`rating:<row-id>:<updatedAt>`; rating changes therefore require a persisted
update timestamp. `createdAt` is the action's timestamp, including for changes.

`kind` determines the additional field:

- `list`: `status` is `to_be_watched`, `watching`, or `dropped`.
- `watched`: `status` is `watched`.
- `rating`: `rating` is a whole number from 1 to 5.

```json
{
  "id": "tracking:42:2026-11-25T20:00:00.000Z",
  "actor": {
    "id": "11111111-1111-4111-8111-111111111111",
    "username": "maya",
    "name": "Maya",
    "image": null
  },
  "kind": "list",
  "movie": {
    "tmdbId": 27205,
    "title": "Inception",
    "posterPath": null
  },
  "status": "watching",
  "createdAt": "2026-11-25T20:00:00.000Z"
}
```

For `watched`, replace `kind` and `status` with `"watched"`. For `rating`,
use `"kind": "rating"` and `"rating": 5` instead of `status`, and a rating ID.
Because history is built from current rows rather than an event log, it can
only return the latest saved version of each row.

## `chat:message`

Sent after saving a message, to all sockets of the receiver and sender,
including the sending socket. Clients deduplicate by `id` against the HTTP
response, conversation history and reconnection catch-up. Render `content`
as text, never as HTML.

```json
{
  "id": 73,
  "senderId": "11111111-1111-4111-8111-111111111111",
  "receiverId": "22222222-2222-4222-8222-222222222222",
  "content": "Hello!",
  "createdAt": "2026-11-25T20:01:00.000Z"
}
```

## `friend:request`

Sent to the addressee after a friend request is saved. `requestId` identifies
the request for subsequent accept or decline actions.

```json
{
  "requestId": 12,
  "from": {
    "id": "11111111-1111-4111-8111-111111111111",
    "username": "maya",
    "name": "Maya",
    "image": null
  },
  "createdAt": "2026-11-25T20:02:00.000Z"
}
```

## `friend:accepted`

Sent to both users after a request is accepted. Each recipient receives the
*other* user's profile as `friend`.

```json
{
  "friend": {
    "id": "11111111-1111-4111-8111-111111111111",
    "username": "maya",
    "name": "Maya",
    "image": null
  }
}
```

## `friend:removed`

Sent to both users after a friendship is removed. `userId` is the other user's
ID for each recipient; subsequent presence and activity events must not be
sent to that former friend.

```json
{
  "userId": "11111111-1111-4111-8111-111111111111"
}
```

## Notifications (bonus #142)

The subject asks for "a complete notification system for **all** creation,
update and deletion actions". JUNO's rule: every create, update or delete
either **notifies the user it affects**, **notifies the account owner** (a
security trail, seen in all their sessions), or **removes the notifications
that no longer make sense**. Users are never notified of their own actions,
except for that account trail. Notifications are stored (`Notification`
table), so they survive a reload and a logout; the three socket events below
only keep every open tab in sync.

### What creates, updates and deletes a notification

| Action in JUNO | C/U/D | Who is notified | Effect |
|---|---|---|---|
| Sign up (email or first 42 login) | C | the new user | `welcome` (not sent live: no tab is open yet) |
| Friend request sent | C | addressee | `friend_request` |
| Friend request accepted, or both asked each other | U | requester | `friend_accepted`; the accepter's `friend_request` (and an old `friend_removed` from the same person) is deleted |
| Friend request declined or cancelled | U/D | — | the addressee's `friend_request` is deleted (a refusal is not announced) |
| Friend removed | D | the other user | `friend_removed`; every notification one of them caused for the other is deleted |
| Message sent | C | receiver | `message`: **one per conversation**, `count` = unread messages; each new message updates the same row. Sent before `chat:message`, so an open conversation reads it |
| Conversation read | U | — | its `message` notification is marked as read |
| Movie added to or moved between lists, marked watched | C/U | friends | `friend_activity`: one per friend and movie, the newest action replaces the older |
| Movie rated, rating changed | C/U | friends | `friend_activity` (`kind: "rating"`), same row |
| Movie removed from a list (and its rating) | D | — | friends' `friend_activity` about it are deleted |
| Rating removed | D | — | friends' `friend_activity` of kind `rating` about it are deleted |
| Password changed | U | me | `account` / `password_changed` |
| Profile edited, avatar changed or removed | U/D | me | `account` / `profile_updated`, `avatar_updated`, `avatar_removed` |
| API key created or revoked | C/D | me | `account` / `api_key_created` (with its name), `api_key_revoked` |
| 42 linked to an existing account | C | me | `account` / `intra42_linked` |
| Account deleted | D | — | the database deletes my notifications and the ones I caused (`onDelete: Cascade` on `userId` and `actorId`) |
| My notification marked as read / unread, all marked as read | U | my other tabs | `notification:updated` |
| My notification deleted | D | my other tabs | `notification:deleted` |

Not notified, on purpose: logging in and out (a session is not a change to the
user's data, and would notify on every visit), and the TMDB refresh of a movie
(no user did it).

### The notification object

Returned by the routes and inside `notification:new`. `type` decides `data`;
both are validated by the shared Zod schema (`notificationSchema`). `actor` is
the user who caused it, with their **current** name and avatar, or `null` for
`welcome` and `account`. `createdAt` is the time of the latest event the row
describes. Clients build the sentence from `type` and `data` and render it as
text, never as HTML.

```json
{
  "id": 18,
  "type": "message",
  "actor": {
    "id": "11111111-1111-4111-8111-111111111111",
    "username": "maya",
    "name": "Maya",
    "image": null
  },
  "data": { "count": 3 },
  "readAt": null,
  "createdAt": "2026-12-14T20:01:00.000Z"
}
```

| `type` | `data` |
|---|---|
| `welcome` | `{}` |
| `friend_request` | `{ "requestId": 12 }` |
| `friend_accepted`, `friend_removed` | `{}` |
| `message` | `{ "count": 3 }` |
| `friend_activity` | `{ "kind": "list", "status": "watching", "movie": {...} }`, `{ "kind": "watched", "movie": {...} }` or `{ "kind": "rating", "rating": 4, "movie": {...} }`; `movie` as in `activity:new` |
| `account` | `{ "action": "password_changed" }`; `api_key_created` adds `"name"` |

### `notification:new`

Sent to the notified user (all their tabs) after a notification is created, or
after an existing one is merged (a new message in the same conversation, a new
action of a friend on the same movie): then `id` is the same and the row is
unread again. Clients replace by `id`.

```json
{ "notification": { "id": 18, "type": "message", "...": "..." }, "unreadCount": 2 }
```

### `notification:updated`

Sent to the user after notifications were marked as read or unread. `ids` is
`"all"` after "mark all as read".

```json
{ "ids": [18], "read": true, "unreadCount": 1 }
```

### `notification:deleted`

Sent to the user after notifications were deleted, by them or because their
cause is gone.

```json
{ "ids": [16], "unreadCount": 0 }
```

### Routes

Logged-in user only (401 otherwise), `Cache-Control: no-store`, errors in the
usual `{ "errors": { ... } }` format. Every query filters on the session's user:
someone else's notification id answers **404**, exactly like an id that does
not exist, so the route never confirms that an id exists.

| Method | Path | Body / query | Answer |
|---|---|---|---|
| `GET` | `/api/notifications` | `?limit=1..50` (default 20), `?cursor=<id>` | 200 `{ notifications, unreadCount, nextCursor }`, newest first; `nextCursor` is the last id of the page, `null` at the end |
| `PATCH` | `/api/notifications/[id]` | JSON `{ "read": true \| false }` | 200 the notification · 400 · 404 · 415 |
| `POST` | `/api/notifications/read-all` | none | 200 `{ "updated": 3 }` |
| `DELETE` | `/api/notifications/[id]` | none | 204 · 400 · 404 |

Pagination is keyset on (`createdAt`, `id`): a row that is merged and moves to
the top while paging can appear twice (clients keep each id once), never be
skipped. A cursor that is not the user's, or was deleted, ends the list.

## `app:error`

Sent to the affected socket when the server reports an application error.
`message` is safe to show to the user and must not expose internal details.
HTTP request errors are returned by their HTTP endpoints, not this event.

```json
{
  "message": "Unable to complete the request."
}
```
