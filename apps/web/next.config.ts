import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Self-contained server for the Docker runner stage (ADR-0006).
  output: "standalone",
  // Monorepo: trace files from the repo root so workspace packages
  // (packages/shared) are copied into the standalone output.
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  poweredByHeader: false,
  // Loaded with Node's require instead of being bundled: the metrics client
  // uses Node internals (perf_hooks, v8, cluster), and one module instance
  // per process keeps a single set of metrics across route bundles (ADR-0008).
  serverExternalPackages: ["@prometheus-io/client"],
  turbopack: {
    root: path.join(import.meta.dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
