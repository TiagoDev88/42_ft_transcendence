// New attempts for database transactions that Postgres cancels (#207, #206).
// A Serializable transaction that crosses another one may be cancelled by
// Postgres (40001, or 40P01 for a deadlock), even when the two touch different
// rows: Postgres watches whole index pages, sometimes whole tables. Two inserts
// of the same unique key at the same moment may also collide (P2002). All of
// them succeed when tried again: the next attempt sees the other result.
// The cancellation reaches us in two shapes (seen in the web logs, Tiago's
// review of #217): inside the transaction Prisma wraps it as P2034; at COMMIT
// Prisma 7 passes on the driver adapter's error, with no `code`, only
// `cause.kind: "TransactionWriteConflict"`. Both are retried.
// Between attempts we wait a random time that grows (backoff with jitter), so
// the cancelled requests do not all come back at the same moment and collide
// again. After the last attempt the database is busy, not broken: the routes
// answer 503 (DatabaseBusyError), never 500.
// Pure: no database, no `server-only`, so the unit tests import it.

/**
 * How many times a transaction is tried in total. With 5, a few of 30 changes
 * to the same list entry at the same moment still gave up; with 8, none did.
 */
export const MAX_ATTEMPTS = 8;

/** The longest wait before the 2nd attempt, in milliseconds; it doubles at each attempt. */
export const BASE_DELAY_MS = 20;

/** Prisma errors worth a new attempt: a serialization conflict and a unique key race. */
export const RETRYABLE_CODES: readonly string[] = ["P2034", "P2002"];

/** The driver adapter's `cause.kind` for Postgres's 40001 and 40P01. */
const ADAPTER_CONFLICT_KIND = "TransactionWriteConflict";

/** Waits the given number of milliseconds. */
export type Wait = (ms: number) => Promise<void>;

const sleep: Wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A transaction cancelled at every attempt: the database is too busy right now. */
export class DatabaseBusyError extends Error {
  constructor(cause: unknown) {
    super(`transaction cancelled ${MAX_ATTEMPTS} times`, { cause });
    this.name = "DatabaseBusyError";
  }
}

/**
 * Runs `attempt`, and runs it again when Postgres cancels it.
 * @param attempt - The work to run, usually a `prisma.$transaction(...)`.
 * @param wait - How to wait between attempts; the unit tests pass a fake.
 * @returns What `attempt` returns, from the first try that succeeds.
 * @throws {@link DatabaseBusyError} after {@link MAX_ATTEMPTS} cancelled tries,
 * with the last error as `cause`; at once, any error that is not retryable.
 */
export async function withRetry<T>(attempt: () => Promise<T>, wait: Wait = sleep): Promise<T> {
  for (let tries = 1; ; tries += 1) {
    try {
      return await attempt();
    } catch (error) {
      if (!isRetryable(error)) throw error;
      if (tries >= MAX_ATTEMPTS) throw new DatabaseBusyError(error);
      await wait(backoffDelay(tries));
    }
  }
}

/**
 * The wait after a cancelled try: a random time from 0 up to a limit that
 * doubles at each try (20, 40, 80... 1280 ms), so about 2.5 s at most in total.
 * @param tries - How many tries were already cancelled, from 1.
 * @param random - A number from 0 (included) to 1 (excluded); the tests pass a fixed one.
 * @returns Whole milliseconds.
 */
export function backoffDelay(tries: number, random: () => number = Math.random): number {
  return Math.floor(random() * BASE_DELAY_MS * 2 ** (tries - 1));
}

/**
 * Tells whether an error is a cancellation worth a new attempt, in either shape.
 * @param error - Anything thrown.
 * @returns True for a code in {@link RETRYABLE_CODES}, or a driver adapter write conflict.
 */
export function isRetryable(error: unknown): boolean {
  return hasRetryableCode(error) || isAdapterConflict(error);
}

function hasRetryableCode(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    RETRYABLE_CODES.includes(String(error.code))
  );
}

function isAdapterConflict(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("cause" in error)) return false;
  const { cause } = error;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "kind" in cause &&
    cause.kind === ADAPTER_CONFLICT_KIND
  );
}
