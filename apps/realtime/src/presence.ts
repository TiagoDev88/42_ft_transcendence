export type PresenceChangeHandler = (
  userId: string,
  online: boolean,
  friendIds: readonly string[],
) => void;

export class PresenceManager {
  private readonly sockets = new Map<string, Set<string>>();
  private readonly friends = new Map<string, Set<string>>();
  private readonly disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly onChange: PresenceChangeHandler,
    private readonly gracePeriodMs = 4_000,
  ) {}

  connect(userId: string, socketId: string, friendIds: readonly string[] | null): void {
    const wasOnline = this.isOnline(userId);
    const timer = this.disconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(userId);
    }

    const sockets = this.sockets.get(userId) ?? new Set<string>();
    sockets.add(socketId);
    this.sockets.set(userId, sockets);
    if (friendIds !== null) {
      this.friends.set(userId, new Set(friendIds.filter((friendId) => friendId !== userId)));
    } else if (!this.friends.has(userId)) {
      this.friends.set(userId, new Set());
    }

    if (!wasOnline) {
      this.onChange(userId, true, this.getFriendIds(userId));
    }
  }

  disconnect(userId: string, socketId: string): void {
    const sockets = this.sockets.get(userId);
    if (!sockets?.delete(socketId) || sockets.size > 0) {
      return;
    }

    const timer = setTimeout(() => {
      this.disconnectTimers.delete(userId);
      if (this.sockets.get(userId)?.size) {
        return;
      }

      this.sockets.delete(userId);
      this.onChange(userId, false, this.getFriendIds(userId));
      this.friends.delete(userId);
    }, this.gracePeriodMs);
    this.disconnectTimers.set(userId, timer);
  }

  addFriend(userId: string, friendId: string): void {
    if (userId === friendId || !this.isOnline(userId)) {
      return;
    }
    const friendIds = this.friends.get(userId) ?? new Set<string>();
    friendIds.add(friendId);
    this.friends.set(userId, friendIds);
  }

  removeFriend(userId: string, friendId: string): void {
    this.friends.get(userId)?.delete(friendId);
  }

  getFriendIds(userId: string): string[] {
    return [...(this.friends.get(userId) ?? [])];
  }

  isOnline(userId: string): boolean {
    return Boolean(this.sockets.get(userId)?.size || this.disconnectTimers.has(userId));
  }

  get connectedUserCount(): number {
    let count = 0;
    for (const sockets of this.sockets.values()) {
      if (sockets.size > 0) {
        count += 1;
      }
    }
    return count;
  }

  close(): void {
    for (const timer of this.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.disconnectTimers.clear();
  }
}
