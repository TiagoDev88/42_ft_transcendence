#!/usr/bin/env node
// Smoke test for the realtime path through nginx:
//   1. a WebSocket with the right Origin connects over wss://
//   2. a WebSocket with a foreign Origin is rejected (allowRequest)
//
// Usage: node scripts/smoke/wss-check.mjs <public-origin> [ca-file]
// Example: node scripts/smoke/wss-check.mjs https://localhost:8443 ./cert.pem
import { readFileSync } from "node:fs";
import { io } from "socket.io-client";

const [origin, caFile] = process.argv.slice(2);
if (!origin) {
  console.error("usage: wss-check.mjs <public-origin> [ca-file]");
  process.exit(2);
}
// Trust only the project's self-signed certificate; never disable verification.
const ca = caFile ? readFileSync(caFile) : undefined;

function attempt(originHeader) {
  return new Promise((resolve) => {
    const socket = io(origin, {
      path: "/socket.io/",
      transports: ["websocket"], // skip polling: test the Upgrade through nginx
      reconnection: false,
      timeout: 5000,
      ca,
      extraHeaders: { Origin: originHeader },
    });
    socket.on("connect", () => {
      const transport = socket.io.engine.transport.name;
      socket.close();
      resolve({ ok: true, detail: `transport=${transport}` });
    });
    socket.on("connect_error", (err) => {
      socket.close();
      resolve({ ok: false, detail: err.message });
    });
  });
}

const good = await attempt(origin);
const bad = await attempt("https://evil.example");

console.log(`same origin    -> ${good.ok ? "connected" : "FAILED"} (${good.detail})`);
console.log(`foreign origin -> ${bad.ok ? "CONNECTED (should be rejected)" : "rejected"} (${bad.detail})`);
process.exit(good.ok && !bad.ok ? 0 : 1);
