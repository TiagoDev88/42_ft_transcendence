"use client";

import { SOCKET_PATH, safeNextPath, type ServerToClientEvents } from "@juno/shared";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";

import { authHref } from "@/components/features/auth-switch";

// One Socket.IO connection per logged-in tab (#99), shared by every page.
// Events and payloads: docs/realtime/events.md.

type JunoSocket = Socket<ServerToClientEvents>;

// connecting: first attempt. connected: events arrive. reconnecting: we were
// connected (or the server was unavailable) and socket.io is trying again.
// offline: the server refused the session, nothing more to try.
export type SocketStatus = "connecting" | "connected" | "reconnecting" | "offline";

type SocketContextValue = {
  socket: JunoSocket | null;
  status: SocketStatus;
  // Friends' presence from presence:update. A friend not in the map is unknown.
  presence: ReadonlyMap<string, boolean>;
};

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  status: "connecting",
  presence: new Map(),
});

// The session middleware refuses with "unavailable" when web does not answer:
// socket.io does not retry a refused handshake on its own, so we do.
const RETRY_AFTER_REFUSAL_MS = 5_000;

export function SocketProvider({ meId, children }: { meId: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // Created once per tab, connected by the effect below. Null on the server.
  // Same origin as the page: https gives wss://, and the session cookie goes with it.
  // WebSocket only: realtime checks the Origin header, and the browser leaves it
  // out of the same-origin GETs of HTTP long-polling.
  const [socket] = useState<JunoSocket | null>(() =>
    typeof window === "undefined"
      ? null
      : io({ path: SOCKET_PATH, transports: ["websocket"], withCredentials: true, autoConnect: false }),
  );
  const [status, setStatus] = useState<SocketStatus>("connecting");
  const [presence, setPresence] = useState<ReadonlyMap<string, boolean>>(new Map());

  // The session ended while we were away (expired, or logged out in another
  // tab): the server refuses the reconnection, so go to log in (#119).
  const goToLogin = useEffectEvent(() => router.replace(authHref("/login", safeNextPath(pathname))));

  // Server data that the socket changes (sidebar badges, friend buttons)
  // comes from server components: refresh them.
  const refresh = useEffectEvent(() => router.refresh());

  // A message to me refreshes the unread badges, except in its own
  // conversation: that page marks it read first, then refreshes.
  const onChatMessage = useEffectEvent((message: Parameters<ServerToClientEvents["chat:message"]>[0]) => {
    if (message.receiverId === meId && pathname !== `/chat/${message.senderId}`) router.refresh();
  });

  useEffect(() => {
    if (!socket) return;
    const s = socket;
    let everConnected = false;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const onConnect = () => {
      setStatus("connected");
      // Things may have happened while we were away: get the badges again.
      if (everConnected) refresh();
      everConnected = true;
    };
    const onDisconnect = (reason: Socket.DisconnectReason) => {
      // "io client disconnect" is us closing the socket (logout, unmount).
      setStatus(reason === "io client disconnect" ? "offline" : "reconnecting");
    };
    const onConnectError = (error: Error) => {
      // s.active: socket.io retries by itself (network error). Otherwise the
      // server refused the handshake: "unauthorized" is final.
      if (s.active) return setStatus(everConnected ? "reconnecting" : "connecting");
      if (error.message === "unauthorized") {
        setStatus("offline");
        return goToLogin();
      }
      setStatus("reconnecting");
      retry = setTimeout(() => s.connect(), RETRY_AFTER_REFUSAL_MS);
    };
    const onPresence: ServerToClientEvents["presence:update"] = ({ userId, online }) => {
      setPresence((current) => new Map(current).set(userId, online));
    };
    const onFriendRemoved: ServerToClientEvents["friend:removed"] = ({ userId }) => {
      setPresence((current) => {
        const next = new Map(current);
        next.delete(userId);
        return next;
      });
      refresh();
    };
    const onFriendChange = () => refresh();
    const onMessage: ServerToClientEvents["chat:message"] = (message) => onChatMessage(message);

    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("connect_error", onConnectError);
    s.on("presence:update", onPresence);
    s.on("friend:removed", onFriendRemoved);
    s.on("friend:request", onFriendChange);
    s.on("friend:accepted", onFriendChange);
    s.on("chat:message", onMessage);
    s.connect();

    // Removes only these listeners: the pages' ones (useSocketEvent) remove themselves.
    return () => {
      clearTimeout(retry);
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("connect_error", onConnectError);
      s.off("presence:update", onPresence);
      s.off("friend:removed", onFriendRemoved);
      s.off("friend:request", onFriendChange);
      s.off("friend:accepted", onFriendChange);
      s.off("chat:message", onMessage);
      s.disconnect();
    };
  }, [socket]);

  return <SocketContext value={{ socket, status, presence }}>{children}</SocketContext>;
}

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}

// Listens to one socket event while the component is on screen; the listener
// is removed when it unmounts. The handler always sees the latest props.
export function useSocketEvent<E extends keyof ServerToClientEvents | "connect">(
  event: E,
  handler: E extends keyof ServerToClientEvents ? ServerToClientEvents[E] : () => void,
): void {
  const { socket } = useSocket();
  const onEvent = useEffectEvent((...args: unknown[]) => (handler as (...a: unknown[]) => void)(...args));

  useEffect(() => {
    if (!socket) return;
    const listener = (...args: unknown[]) => onEvent(...args);
    socket.on(event as "connect", listener);
    return () => {
      socket.off(event as "connect", listener);
    };
  }, [socket, event]);
}

// "online" or "offline" for a friend, undefined while unknown (not a friend,
// or the socket has not told us yet).
export function usePresence(userId: string): "online" | "offline" | undefined {
  const { presence } = useSocket();
  const online = presence.get(userId);
  return online === undefined ? undefined : online ? "online" : "offline";
}
