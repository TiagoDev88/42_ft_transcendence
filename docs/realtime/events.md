# Real-time server-to-client events

This is the proposed contract for the Real-Time Social Hub. It lets the
frontend use mocks while the backend is being built; it does not mean these
events are implemented or approved yet. Coordinate validation with Tiago
(#40) and review screen requirements with Bruna.

The shared TypeScript payloads and Socket.IO event map are exported from
`@juno/shared` as `ServerToClientEvents`. Event names use `domain:action`.
All user IDs are UUID strings; timestamps are UTC ISO 8601 strings. Movie IDs
are TMDB IDs. `image` and `posterPath` are nullable paths, not full URLs.

These are server-to-client events only. In particular, messages are submitted
to `web` over HTTP, not via the PoC's `chat:send` socket event. Only `web`
writes to the database; it emits after a successful save, and `realtime`
delivers to the intended users. Sockets must be authenticated before receiving
private events.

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
presence snapshot.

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

## `app:error`

Sent to the affected socket when the server reports an application error.
`message` is safe to show to the user and must not expose internal details.
HTTP request errors are returned by their HTTP endpoints, not this event.

```json
{
  "message": "Unable to complete the request."
}
```
