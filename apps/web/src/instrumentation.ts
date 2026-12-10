/**
 * Next.js calls it once, when a server starts and before the first request,
 * never during `next build`. Next.js also compiles this file for the Edge
 * runtime, so the Node.js code is in its own file, as its docs recommend.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { stopWithoutDatabaseUrl } = await import("./instrumentation-node");
    stopWithoutDatabaseUrl();
  }
}
