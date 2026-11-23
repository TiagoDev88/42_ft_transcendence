// Reads and validates the environment once, at startup. Fail fast: a missing
// variable should stop the container with a clear message, not cause a
// confusing error later.

export type Config = {
  port: number;
  /** Public origin of the app, e.g. https://localhost:8443 (normalized). */
  publicOrigin: string;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? "4000");
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }

  const rawOrigin = env.PUBLIC_ORIGIN;
  if (!rawOrigin) {
    throw new Error("PUBLIC_ORIGIN is required (see .env.example)");
  }
  // URL.origin drops default ports, so https://localhost:443 and
  // https://localhost compare equal, matching what browsers send.
  const publicOrigin = new URL(rawOrigin).origin;

  return { port, publicOrigin };
}
