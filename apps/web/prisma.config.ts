// Prisma CLI configuration (Prisma 7). Read by every `prisma` command.
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // `prisma db seed` (#140). The condition lets a script import `server-only` files, as in `npm test`.
    seed: "tsx --conditions=react-server prisma/seed.ts",
  },
  datasource: {
    // Set by docker-compose.yml. `?? ""` lets `prisma generate` run without it (Docker build, CI).
    url: process.env.DATABASE_URL ?? "",
  },
});
