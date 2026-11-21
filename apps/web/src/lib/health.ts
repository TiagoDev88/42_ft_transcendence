import "server-only";
import { Client } from "pg";

// Opens a short-lived connection and runs SELECT 1. Prisma will own the
// application's database access (#12); this check stays independent of it so
// readiness keeps working while the schema evolves.
export async function checkDatabase(): Promise<"ok" | "error"> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("health: DATABASE_URL is not set");
    return "error";
  }
  const client = new Client({ connectionString, connectionTimeoutMillis: 2000 });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return "ok";
  } catch (error) {
    console.error("health: database check failed:", (error as Error).message);
    return "error";
  } finally {
    await client.end().catch(() => {});
  }
}
