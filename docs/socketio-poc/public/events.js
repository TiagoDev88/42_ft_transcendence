export const EVENTS = Object.freeze({
  SESSION_READY: "session:ready",
  PRESENCE_UPDATE: "presence:update",
  CHAT_SEND: "chat:send",
  CHAT_MESSAGE: "chat:message",
  APP_ERROR: "app:error",
});

export function createEmitter(io) {
  return Object.freeze({
    toUser(userId, event, payload) {
      io.to(`user:${userId}`).emit(event, payload);
    },
    toSocket(socket, event, payload) {
      socket.emit(event, payload);
    },
  });
}
