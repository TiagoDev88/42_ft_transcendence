# Proof of Concept: Socket.io Real-Time Service

**Sprint 0 (9 Nov – 15 Nov)** · **Owner:** Edgar · **Depends on:** Tiago (session strategy)

## Goal
Remove the technical unknown of the real-time layer before Sprint 1: prove that an isolated Express + Socket.io server can talk to a client, and define the single place that emits events.

## Sprint 0 tasks (from `epics_by_sprint.md`)
- [x] Isolated Express + Socket.io server connected to a plain HTML page (`../socketio-poc/`).
- [x] Design the single place that emits events.
- [ ] Agree with Tiago on session validation.

Out of scope: friends, chat persistence, Docker, `wss://` proxy (Sprint 1 and later).

## 1. Architecture

### Diagram 1: Components
```mermaid
flowchart LR
    A["HTML page<br/>(client)"] -- "connect + credential" --> B["Session validation"]
    B --> C["Handlers"]
    C --> D["Events module<br/>(only place that emits)"]
    D -- "events" --> A
```

### Diagram 2: Message flow (sequence)

```mermaid
sequenceDiagram
    participant A as Tab A
    participant S as Socket.io service
    participant E as events module
    participant B as Tab B

    A->>S: connect (auth: credential)
    S->>S: io.use() validates session
    S-->>A: connected (joins user:A)
    S->>E: toRoom(presence:update, A online)
    E-->>B: presence:update
    A->>S: chat:message
    S->>E: toUser(B, chat:message)
    E-->>B: chat:message
    A--xS: disconnect
    S->>E: toRoom(presence:update, A offline)
    E-->>B: presence:update
```
- Express and Socket.io share one HTTP server; the HTML page is served statically.
- It is a separate microservice from Next.js (module: *Real-time features using WebSockets*).

## 2. Single place that emits events
**Rule:** one shared module owns the event names, and one server-side emitter owns all server emits. Client code can emit client-to-server commands.

```js
// src/events.js
const EVENTS = {
  PRESENCE_UPDATE: 'presence:update',
  ACTIVITY_NEW:    'activity:new',
  CHAT_MESSAGE:    'chat:message',
  ERROR:           'app:error',
};

function createEmitter(io) {
  return {
    toUser:   (userId, event, payload) => io.to(`user:${userId}`).emit(event, payload),
    toRoom:   (room, event, payload)   => io.to(room).emit(event, payload),
    toSocket: (socket, event, payload) => socket.emit(event, payload),
  };
}
module.exports = { EVENTS, createEmitter };
```
- Naming: `domain:action`.
- On connect, each user joins `user:<id>` (multi-tab and multi-device work automatically).
- Friends' activity is sent to each friend's `user:<id>` room.
- Next.js can trigger events via an internal HTTP endpoint of the service, which calls the same emitter.
- Benefits: one place to grep, payloads defined once, easy to log, rate-limit and test.

## 3. Session validation (to agree with Tiago)
Tiago decides NextAuth or manual JWT in this sprint. The Socket.io service must validate that same session in the handshake.

| Strategy | How the service validates | Notes |
|---|---|---|
| Manual JWT | Client sends the token in `io({ auth: { token } })`; `io.use()` verifies the signature with a shared secret. | Simplest for a separate service. Needs expiry handling. |
| NextAuth (JWT session) | Read the session cookie from `socket.handshake.headers.cookie`, decode with `next-auth/jwt` and the shared `NEXTAUTH_SECRET`. | Cookies must reach the service (same origin or proxy). |
| NextAuth (database session) | Look up the session token in Postgres, or ask Next.js to verify it. | Extra dependency on DB or Next.js. |

**Proposal for the PoC:** verify a signed JWT in `io.use()`, reject with `unauthorized` otherwise, and store the user in `socket.data.user`. Works for manual JWT directly and for NextAuth JWT sessions by swapping the decode function.

**Questions for Tiago**
1. NextAuth or manual JWT?
2. Where does the credential live (HttpOnly cookie or token readable by JS)?
3. Name of the shared secret in `.env` (coordinate with Gabriel's `.env.example`)?
4. On logout or expiry, do we disconnect the user's sockets?

**Decision:** _pending, fill in after talking with Tiago._

## 4. Demo script
1. Run `cd socketio-poc && npm install && npm start`.
2. Open `http://127.0.0.1:3000` in two tabs and connect as `demo-alice` and `demo-bob`.
3. Confirm both tabs show a connected session and see each other's online status.
4. Send a message from one tab; both tabs receive it through the server emitter.
5. Disconnect one tab; the other receives `presence:update` (offline).
6. Try any other token and confirm the handshake is rejected with `unauthorized`.

The accepted tokens are hard-coded demo credentials, not production session validation. See `../socketio-poc/README.md`.

## 5. Done when
- [x] Server runs locally and the plain HTML page connects and receives live events.
- [x] All server emits go through the events module.
- [x] Invalid demo credentials are rejected at the handshake.
- [ ] Session validation method agreed with Tiago and written in section 3.

## 6. Risks and next steps
- Cookie vs token mismatch behind the HTTPS proxy → align with Gabriel (`wss://`).
- Sprint 1: Socket.io microservice in Docker with real session validation, plus presence groundwork.
- Sprint 2: build the real emitter for presence, activity feed, friends and chat.
