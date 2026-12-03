// Prometheus metrics for realtime (ADR-0008). Every metric of this service is
// declared here; the realtime owner calls countEvent() from the event code.
import { Counter, Gauge, Registry, collectDefaultMetrics } from "@prometheus-io/client";
import type { ServerToClientEvents } from "@juno/shared";
import type { Server } from "socket.io";

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

const socketEvents = new Counter({
  name: "socketio_events_total",
  help: "Socket.io events sent to clients.",
  labelNames: ["event"] as const,
  registers: [registry],
});

/**
 * Counts one event sent to clients. Call it where realtime emits, once per
 * event (not once per recipient socket).
 *
 * The type only accepts names from ServerToClientEvents in @juno/shared, so a
 * label value can never come from a client: each new string would create a
 * new time series (a cheap way to exhaust Prometheus memory).
 */
export function countEvent(event: keyof ServerToClientEvents): void {
  socketEvents.inc({ event });
}

/**
 * Registers the connected-clients gauge. Read from Socket.io at scrape time
 * instead of counting connects and disconnects, so the value cannot drift.
 */
export function registerSocketMetrics(io: Server, getConnectedUserCount: () => number): void {
  new Gauge({
    name: "socketio_connected_clients",
    help: "Socket.io clients currently connected.",
    registers: [registry],
    collect() {
      this.set(io.engine.clientsCount);
    },
  });

  new Gauge({
    name: "realtime_connected_users",
    help: "Users with at least one authenticated Socket.io connection.",
    registers: [registry],
    collect() {
      this.set(getConnectedUserCount());
    },
  });
}
