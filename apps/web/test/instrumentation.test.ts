// Unit tests of the check made when `web` starts (#170). `process.exit` and
// the console are mocked, so the test itself keeps running.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { afterEach, test, type TestContext } from "node:test";
import { stopWithoutDatabaseUrl } from "../src/instrumentation-node";

const original = process.env.DATABASE_URL;

afterEach(() => setDatabaseUrl(original));

function setDatabaseUrl(value: string | undefined): void {
  if (value === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = value;
  }
}

/** Runs the check with this DATABASE_URL; returns the exit codes and the messages. */
function start(t: TestContext, databaseUrl: string | undefined) {
  const exit = t.mock.method(process, "exit", (() => undefined) as unknown as typeof process.exit);
  const log = t.mock.method(console, "error", () => {});
  setDatabaseUrl(databaseUrl);
  stopWithoutDatabaseUrl();
  return {
    exitCodes: exit.mock.calls.map((call) => call.arguments[0]),
    messages: log.mock.calls.map((call) => String(call.arguments[0])),
  };
}

test("the server starts when DATABASE_URL is set", (t) => {
  assert.deepEqual(start(t, "postgresql://juno:secret@postgres:5432/juno"), { exitCodes: [], messages: [] });
});

for (const [name, value] of [["missing", undefined], ["empty", ""], ["blank", "  "]] as const) {
  test(`a ${name} DATABASE_URL stops the server and names the variable`, (t) => {
    const { exitCodes, messages } = start(t, value);
    assert.deepEqual(exitCodes, [1]);
    assert.match(messages.join(), /DATABASE_URL is not set/);
  });
}
