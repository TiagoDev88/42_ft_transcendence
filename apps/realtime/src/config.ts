// Reads and validates the environment once, at startup. Fail fast: a missing
// variable should stop the container with a clear message, not cause a
// confusing error later.

export type Config = {
  port: number;
  /** Public origin of the app, e.g. https://localhost:8443 (normalized). */
  publicOrigin: string;
  webInternalUrl: string;
  internalApiSecret: string;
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

  const rawWebInternalUrl = env.WEB_INTERNAL_URL;
  if (!rawWebInternalUrl) {
    throw new Error("WEB_INTERNAL_URL is required (see .env.example)");
  }
  const webInternalUrl = new URL(rawWebInternalUrl);
  if (webInternalUrl.protocol !== "http:" || webInternalUrl.pathname !== "/") {
    throw new Error("WEB_INTERNAL_URL must be an http origin, e.g. http://web:3000");
  }

  const internalApiSecret = env.INTERNAL_API_SECRET;
  if (!internalApiSecret) {
    throw new Error("INTERNAL_API_SECRET is required (see .env.example)");
  }

  return { port, publicOrigin, webInternalUrl: webInternalUrl.origin, internalApiSecret };
}
