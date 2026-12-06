import type { RealtimeEmitter } from "./events.js";
import { countEvent } from "./metrics.js";
import type { PresenceManager } from "./presence.js";
import type { RealtimeServer } from "./session.js";

export function registerPresenceSocketHandlers(
  io: RealtimeServer,
  emitter: RealtimeEmitter,
  presence: PresenceManager,
): void {
  io.on("connection", (socket) => {
    const user = socket.data.user;
    socket.on("disconnect", (reason) => {
      presence.disconnect(user.id, socket.id);
      console.log(`socket disconnected id=${socket.id} reason=${reason}`);
    });

    void Promise.resolve(socket.join(`user:${user.id}`)).then(() => {
      if (!socket.connected) {
        return;
      }
      presence.connect(user.id, socket.id, user.friendIds);
      socket.emit("session:ready", {
        userId: user.id,
        username: user.username,
        name: user.name,
      });
      for (const friendId of presence.getFriendIds(user.id)) {
        socket.emit("presence:update", {
          userId: friendId,
          online: presence.isOnline(friendId),
        });
        countEvent("presence:update");
      }
      console.log(`socket connected id=${socket.id} userId=${user.id} total=${io.engine.clientsCount}`);
    }).catch((error: unknown) => {
      console.error(`Failed to join socket room for user ${user.id}:`, error);
      socket.disconnect(true);
    });
  });
}
