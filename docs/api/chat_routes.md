# Chat routes

The chat API stores every message in `web` and then emits the same
`chat:message` payload to the sender and receiver through the realtime service.
All routes require a session. A sender may message only an accepted friend.

Message content is trimmed, must not be empty, and is limited to 500
characters. It is returned as text; clients must render it as text, never as
HTML. IDs are stable so clients can deduplicate live events against history.

## `POST /api/messages`

Send a message to a friend.

- **Input:** `{ "receiverId": "<user UUID>", "content": "hello" }`
- **Success:** 201 · `ChatMessage`
- **Errors:** 400 (invalid body, empty or oversized content, self-message) ·
  401 · 403 (not currently friends) · 409 (retry after a concurrent
  friendship change) · 429 (rate limit, from nginx)
- **Limit:** 30 messages per minute per session, with a burst of 20, set in
  nginx (#196, `docs/infra/README.md`). Over it: `429` with
  `{ "errors": { "_": "Too many requests. Try again in a minute." } }` and
  `Retry-After: 60`. Reading history (`GET`) is not limited.

The database write and friendship check use a serializable transaction.
Realtime delivery happens only after the message is committed. A realtime
delivery failure does not undo the saved message; history remains the source
for reconnecting clients.

## `GET /api/messages`

Read a conversation, oldest to newest within the returned page.

- **Name / path:** `GET /api/messages?friendId=&limit=&cursor=&since=`
- **Input:** `friendId` (required UUID) · `limit` (optional, 1–50, default 20) ·
  `cursor` (optional positive message ID) · `since` (optional ISO 8601 UTC
  timestamp)
- **Success:** 200 · `ChatHistoryPage`
- **Errors:** 400 · 401

Without `since`, `cursor` loads older messages whose IDs are smaller than the
cursor; `nextCursor` is the oldest returned message ID when `hasMore` is true.
With `since`, results are at or after the timestamp and ordered by ID; pass
`nextCursor` with the same `since` to continue catch-up without gaps.
Both `id` and `createdAt` are assigned when a message is inserted. Concurrent
messages can therefore commit in an order that differs from their assigned
IDs. A client that reconnects in that commit window may receive a subsequent
cursor and miss a message that committed later; reconciling through a full
history refresh is the fallback.

```json
{
  "messages": [
    {
      "id": 73,
      "senderId": "11111111-1111-4111-8111-111111111111",
      "receiverId": "22222222-2222-4222-8222-222222222222",
      "content": "Hello!",
      "createdAt": "2026-11-25T20:01:00.000Z"
    }
  ],
  "nextCursor": null,
  "hasMore": false
}
```

Conversation history remains available after the friendship is removed; new
messages are refused once the friendship is no longer accepted.

## `GET /api/messages/conversations`

List conversations with their latest message and number of unread messages.

- **Input:** none
- **Success:** 200 · `ChatConversation[]`, most recently active first
- **Errors:** 401

```json
[
  {
    "friend": {
      "id": "22222222-2222-4222-8222-222222222222",
      "username": "alex",
      "name": "Alex",
      "image": null
    },
    "lastMessage": {
      "id": 73,
      "senderId": "11111111-1111-4111-8111-111111111111",
      "receiverId": "22222222-2222-4222-8222-222222222222",
      "content": "Hello!",
      "createdAt": "2026-11-25T20:01:00.000Z"
    },
    "unreadCount": 1
  }
]
```

`readAt` is stored per message. It is not exposed in the event payload; the
conversation's `unreadCount` is the client-facing read state.

## `POST /api/messages/conversations/{friendId}/read`

Mark incoming messages from this user as read.

- **Input:** `friendId` in the path (UUID)
- **Success:** 204, no body
- **Errors:** 400 · 401

The operation is idempotent and only updates messages addressed to the
authenticated user.

## Acceptance smoke test

With the JUNO stack running, execute `scripts/smoke/messages-api.sh`. It
registers three temporary users, tests message validation and friendship
rules, verifies HTTP history and read counts, and checks live delivery over
Socket.IO before removing the temporary users.
