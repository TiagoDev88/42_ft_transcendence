// Contracts shared by apps/web and apps/realtime.
// Keep this package dependency-free until the team picks the validation
// library (#36). Changes here affect both services: Tech Lead review required.

/** Path where Socket.io is served, behind nginx, on the same origin as the web app. */
export const SOCKET_PATH = "/socket.io/";

/** Shape returned by every service's health endpoints. */
export type HealthStatus = {
  status: "ok" | "error";
  service: "web" | "realtime";
  checks?: Record<string, "ok" | "error">;
};
