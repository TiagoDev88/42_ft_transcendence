// Prisma CLI configuration (Prisma 7). Read by every `prisma` command.
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Set by docker-compose.yml. `?? ""` lets `prisma generate` run without it (Docker build, CI).
    url: process.env.DATABASE_URL ?? "",
  },
});
