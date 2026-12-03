import type {
  InternalEventName,
  ServerToClientEvents,
} from "@juno/shared";
import type { BroadcastOperator } from "socket.io";

type InternalServerToClientEvents = Pick<ServerToClientEvents, InternalEventName>;
type EventPublisher = Pick<BroadcastOperator<InternalServerToClientEvents, never>, "emit">;
type RoomInspector = { fetchSockets(): Promise<unknown[]> };

export type SocketEventServer = {
  to(rooms: string[]): EventPublisher;
  in(room: string): RoomInspector;
};

export function createEmitter(io: SocketEventServer) {
  function toUsers<K extends InternalEventName>(
    userIds: readonly string[],
    event: K,
    payload: Parameters<InternalServerToClientEvents[K]>[0],
  ): void {
    const rooms = [...new Set(userIds.map((userId) => `user:${userId}`))];
    if (rooms.length === 0) {
      return;
    }

    // Socket.IO's variadic tuple type loses the event/payload correlation for generic K.
    const args = [payload] as Parameters<InternalServerToClientEvents[K]>;
    io.to(rooms).emit(event, ...args);
  }

  return {
    toUser<K extends InternalEventName>(
      userId: string,
      event: K,
      payload: Parameters<InternalServerToClientEvents[K]>[0],
    ): void {
      toUsers([userId], event, payload);
    },
    toUsers,
    async isUserOnline(userId: string): Promise<boolean> {
      const sockets = await io.in(`user:${userId}`).fetchSockets();
      return sockets.length > 0;
    },
  };
}

export type RealtimeEmitter = ReturnType<typeof createEmitter>;
