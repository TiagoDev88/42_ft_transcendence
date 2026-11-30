// JUNO real-time service: Socket.IO transport and internal event relay.
import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import { SOCKET_PATH, type HealthStatus } from "@juno/shared";
import { loadConfig } from "./config.js";
import { createEmitter } from "./events.js";
import { createInternalEventsRouter } from "./internal-events.js";

const config = loadConfig();
const internalApiSecret = process.env.INTERNAL_API_SECRET;
if (!internalApiSecret) {
  throw new Error("INTERNAL_API_SECRET is required (see .env.example)");
}

const app = express();
app.disable("x-powered-by");

// Liveness: the process is up and the event loop answers.
app.get("/health", (_req, res) => {
  const body: HealthStatus = { status: "ok", service: "realtime" };
  res.json(body);
});

// Readiness: no external dependencies yet. Add checks here when the service
// starts calling web (session validation) or anything else.
app.get("/health/ready", (_req, res) => {
  const body: HealthStatus = { status: "ok", service: "realtime", checks: {} };
  res.json(body);
});

const httpServer = createServer(app);

const io = new Server(httpServer, {
  path: SOCKET_PATH,
  serveClient: false,
  // Same-origin deployment behind nginx: no CORS. We still check Origin on
  // every handshake (defense in depth against cross-site WebSocket hijacking).
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    const allowed = origin !== undefined && normalizeOrigin(origin) === config.publicOrigin;
    callback(null, allowed);
  },
});

app.use(
  "/internal/events",
  createInternalEventsRouter(internalApiSecret, createEmitter(io)),
);

io.on("connection", (socket) => {
  console.log(`socket connected id=${socket.id} total=${io.engine.clientsCount}`);
  socket.on("disconnect", (reason) => {
    console.log(`socket disconnected id=${socket.id} reason=${reason}`);
  });
});

httpServer.listen(config.port, "0.0.0.0", () => {
  console.log(`realtime listening on :${config.port} (origin ${config.publicOrigin})`);
});

// Docker sends SIGTERM on stop. Close sockets and the HTTP server so the
// container stops in under a second instead of being killed after 10 s.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    console.log(`${signal} received, shutting down`);
    io.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}
