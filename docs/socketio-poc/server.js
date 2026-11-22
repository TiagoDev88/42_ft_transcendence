import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "socket.io";
import { createEmitter, EVENTS } from "./public/events.js";

const DEMO_USERS = new Map([
  ["demo-alice", { id: "alice", name: "Alice", peerId: "bob" }],
  ["demo-bob", { id: "bob", name: "Bob", peerId: "alice" }],
]);

export function createDemoServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer);
  const emit = createEmitter(io);
  const onlineCounts = new Map();

  app.use(express.static(fileURLToPath(new URL("./public/", import.meta.url))));

  io.use((socket, next) => {
    const user = DEMO_USERS.get(socket.handshake.auth?.token);
    if (!user) {
      next(new Error("unauthorized"));
      return;
    }

    socket.data.user = user;
    next();
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    const wasOffline = !onlineCounts.has(user.id);
    onlineCounts.set(user.id, (onlineCounts.get(user.id) ?? 0) + 1);
    socket.join(`user:${user.id}`);

    emit.toSocket(socket, EVENTS.SESSION_READY, {
      userId: user.id,
      name: user.name,
    });
    emit.toSocket(socket, EVENTS.PRESENCE_UPDATE, {
      userId: user.peerId,
      online: (onlineCounts.get(user.peerId) ?? 0) > 0,
    });

    if (wasOffline) {
      emit.toUser(user.peerId, EVENTS.PRESENCE_UPDATE, {
        userId: user.id,
        online: true,
      });
    }

    socket.on(EVENTS.CHAT_SEND, (payload) => {
      const text = typeof payload?.text === "string" ? payload.text.trim() : "";
      if (!text || text.length > 500) {
        emit.toSocket(socket, EVENTS.APP_ERROR, {
          message: "Message must contain 1-500 characters.",
        });
        return;
      }

      const message = {
        fromUserId: user.id,
        fromName: user.name,
        text,
        sentAt: new Date().toISOString(),
      };
      emit.toUser(user.id, EVENTS.CHAT_MESSAGE, message);
      emit.toUser(user.peerId, EVENTS.CHAT_MESSAGE, message);
    });

    socket.on("disconnect", () => {
      const remainingSockets = (onlineCounts.get(user.id) ?? 1) - 1;
      if (remainingSockets > 0) {
        onlineCounts.set(user.id, remainingSockets);
        return;
      }

      onlineCounts.delete(user.id);
      emit.toUser(user.peerId, EVENTS.PRESENCE_UPDATE, {
        userId: user.id,
        online: false,
      });
    });
  });

  return { app, httpServer, io };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  const { httpServer } = createDemoServer();
  httpServer.listen(port, "127.0.0.1", () => {
    console.log(`Socket.io PoC listening at http://127.0.0.1:${port}`);
  });
}
