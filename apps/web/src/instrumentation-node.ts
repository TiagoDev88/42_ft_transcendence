/**
 * Ends the process when DATABASE_URL is missing, with the reason in the logs
 * (#170). Without it, `pg` tries localhost:5432 and the first query fails with
 * an unrelated "connection refused". Throwing is not enough: Next.js 16.4.6
 * would keep running and answer 500 to every request.
 */
export function stopWithoutDatabaseUrl(): void {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error("web cannot start: DATABASE_URL is not set (docker-compose.yml builds it for `web`)");
    process.exit(1);
  }
}
