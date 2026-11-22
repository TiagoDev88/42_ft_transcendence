# Socket.io PoC

This is a local, isolated Express + Socket.io demo for the Sprint 0 real-time work.
It demonstrates handshake validation, user rooms, a single server-side emitter,
chat messages, and online/offline presence.

## Run it

```sh
cd socketio-poc
npm install
npm start
```

Open <http://127.0.0.1:3000> in two tabs:

1. Connect the first tab with `demo-alice`.
2. Connect the second tab with `demo-bob`.
3. Send a message from either tab and check that both receive it.
4. Disconnect a tab and check the other tab's presence log.
5. Try any other token to see the handshake rejected as `unauthorized`.

The demo listens on `127.0.0.1` only. It has no persistent data, friends list,
or real account integration.

## Test

```sh
npm test
```

## Important

The two accepted tokens are hard-coded demo credentials. They demonstrate the
Socket.io middleware flow only; they are **not** real session validation and
must never be used in production. Replace the lookup in `server.js` with the
session verification agreed with Tiago before integrating this service.
