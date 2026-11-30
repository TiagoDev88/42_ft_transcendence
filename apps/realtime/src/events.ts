import type {
  InternalEventName,
  InternalEventPayload,
} from "@juno/shared";

type EventPublisher = {
  emit<K extends InternalEventName>(
    event: K,
    payload: InternalEventPayload<K>,
  ): unknown;
};

export type SocketEventServer = {
  to(rooms: string[]): EventPublisher;
};

export function createEmitter(io: SocketEventServer) {
  function toUsers<K extends InternalEventName>(
    userIds: readonly string[],
    event: K,
    payload: InternalEventPayload<K>,
  ): void {
    const rooms = [...new Set(userIds.map((userId) => `user:${userId}`))];
    if (rooms.length === 0) {
      return;
    }

    io.to(rooms).emit(event, payload);
  }

  return {
    toUser<K extends InternalEventName>(
      userId: string,
      event: K,
      payload: InternalEventPayload<K>,
    ): void {
      toUsers([userId], event, payload);
    },
    toUsers,
  };
}

export type RealtimeEmitter = ReturnType<typeof createEmitter>;
