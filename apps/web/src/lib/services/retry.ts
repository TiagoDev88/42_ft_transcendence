// New attempts for database transactions that Postgres cancels (#207, #206).
// A Serializable transaction that crosses another one may be cancelled by
// Postgres (Prisma error P2034), and two inserts of the same unique key at
// the same moment may collide (P2002). Both succeed when tried again: the
// second attempt sees the other transaction's result. Any other error is
// thrown at once.
// Pure: no database, no `server-only`, so the unit tests import it.

/** How many times a transaction is tried in total. */
export const MAX_ATTEMPTS = 3;

/** Prisma errors worth a new attempt: a serialization conflict and a unique key race. */
export const RETRYABLE_CODES: readonly string[] = ["P2034", "P2002"];

/**
 * Runs `attempt`, and runs it again when Postgres cancels it.
 * @param attempt - The work to run, usually a `prisma.$transaction(...)`.
 * @returns What `attempt` returns, from the first try that succeeds.
 * @throws The last error after {@link MAX_ATTEMPTS} tries, or at once any
 * error that is not in {@link RETRYABLE_CODES}.
 */
export async function withRetry<T>(attempt: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries += 1) {
    try {
      return await attempt();
    } catch (error) {
      if (tries >= MAX_ATTEMPTS || !isRetryable(error)) {
        throw error;
      }
    }
  }
}

/**
 * Tells whether an error is one of the Prisma errors worth a new attempt.
 * @param error - Anything thrown.
 * @returns True when it has a `code` listed in {@link RETRYABLE_CODES}.
 */
export function isRetryable(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    RETRYABLE_CODES.includes(String(error.code))
  );
}
