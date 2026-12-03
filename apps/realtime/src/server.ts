// JUNO real-time service: authenticated Socket.IO transport and internal event relay.
import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import {
  SOCKET_PATH,
  type HealthStatus,
  type ServerToClientEvents,
} from "@juno/shared";
import { loadConfig } from "./config.js";
import { createEmitter } from "./events.js";
import { createInternalEventsRouter } from "./internal-events.js";
import {
  createSessionMiddleware,
  type SessionUser,
  type SocketData,
} from "./session.js";
import { registerSocketMetrics, registry } from "./metrics.js";

const config = loadConfig();

type ClientToServerEvents = Record<string, (...args: never[]) => void>;
type InterServerEvents = Record<string, (...args: never[]) => void>;

const app = express();
app.disable("x-powered-by");

// Liveness: the process is up and the event loop answers.
app.get("/health", (_req, res) => {
  const body: HealthStatus = { status: "ok", service: "realtime" };
  res.json(body);
});

// Readiness includes web because new socket connections depend on its session
// endpoint being available.
app.get("/health/ready", async (_req, res) => {
  let webStatus: "ok" | "error" = "error";
  try {
    const response = await fetch(new URL("/api/health/ready", config.webInternalUrl), {
      signal: AbortSignal.timeout(2_000),
    });
    if (response.ok) {
      webStatus = "ok";
    } else {
      console.error(`Web readiness check returned ${response.status}`);
    }
  } catch (error) {
    console.error("Web readiness check failed:", error);
  }

  const status = webStatus === "ok" ? "ok" : "error";
  const body: HealthStatus = {
    status,
    service: "realtime",
    checks: { web: webStatus },
  };
  res.status(status === "ok" ? 200 : 503).json(body);
});

// Prometheus scrape endpoint (ADR-0008). Internal only: nginx proxies just
// /socket.io/ to this service, so /metrics is unreachable from outside.
app.get("/metrics", async (_req, res) => {
  res
    .set("Content-Type", registry.contentType)
    .set("Cache-Control", "no-store")
    .send(await registry.metrics());
});

const httpServer = createServer(app);

const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>(httpServer, {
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
  createInternalEventsRouter(config.internalApiSecret, createEmitter(io)),
);
io.use(createSessionMiddleware(config));

registerSocketMetrics(io);

io.on("connection", (socket) => {
  const user: SessionUser = socket.data.user;
  socket.on("disconnect", (reason) => {
    console.log(`socket disconnected id=${socket.id} reason=${reason}`);
  });

  void Promise.resolve(socket.join(`user:${user.id}`)).then(() => {
    socket.emit("session:ready", {
      userId: user.id,
      username: user.username,
      name: user.name,
    });
    console.log(`socket connected id=${socket.id} userId=${user.id} total=${io.engine.clientsCount}`);
  }).catch((error: unknown) => {
    console.error(`Failed to join socket room for user ${user.id}:`, error);
    socket.disconnect(true);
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
