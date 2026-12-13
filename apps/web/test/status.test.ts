import assert from "node:assert/strict";
import { test } from "node:test";

import { backupState, buildStatusReport, type StatusDeps } from "../src/lib/status";

// Status page checks (#61), with fake dependencies: no network, no database.

const NOW = new Date("2026-12-13T12:00:00Z");
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const status = (ok: boolean, successMinutesAgo: number | null) =>
  JSON.stringify({
    lastAttemptAt: minutesAgo(0),
    lastAttemptOk: ok,
    lastSuccessAt: successMinutesAgo === null ? null : minutesAgo(successMinutesAgo),
  });

test("backups: up after a recent successful run", () => {
  assert.deepEqual(backupState(status(true, 10), NOW, 360), { state: "up", lastSuccessAt: minutesAgo(10) });
});

test("backups: one missed run is tolerated, two are not", () => {
  assert.equal(backupState(status(true, 2 * 360 + 15), NOW, 360).state, "up");
  assert.equal(backupState(status(true, 2 * 360 + 16), NOW, 360).state, "down");
});

test("backups: down when the last attempt failed, but the last success is still shown", () => {
  assert.deepEqual(backupState(status(false, 30), NOW, 360), { state: "down", lastSuccessAt: minutesAgo(30) });
});

test("backups: down with no file, invalid JSON, or no success yet", () => {
  assert.equal(backupState(null, NOW, 360).state, "down");
  assert.equal(backupState("{oops", NOW, 360).state, "down");
  assert.equal(backupState("42", NOW, 360).state, "down");
  assert.deepEqual(backupState(status(true, null), NOW, 360), { state: "down", lastSuccessAt: null });
  assert.equal(backupState(JSON.stringify({ lastAttemptOk: true, lastSuccessAt: "<script>" }), NOW, 360).state, "down");
});

function deps(overrides: Partial<StatusDeps> = {}): StatusDeps {
  return {
    now: () => NOW,
    checkDatabase: async () => "ok",
    // nginx's port 80 answers 301; everything else 200.
    httpGet: async (url) => (url === "http://nginx/" ? 301 : 200),
    checkTmdb: async () => "up",
    readBackupStatus: async () => status(true, 5),
    backupIntervalMinutes: 360,
    ...overrides,
  };
}

const stateOf = (report: Awaited<ReturnType<typeof buildStatusReport>>, id: string) =>
  report.services.find((service) => service.id === id)?.state;

test("every service up on a healthy stack", async () => {
  const report = await buildStatusReport(deps());
  assert.equal(report.checkedAt, NOW.toISOString());
  assert.equal(report.services.length, 10);
  assert.deepEqual(
    report.services.filter((service) => service.state !== "up").map((service) => service.id),
    [],
  );
});

test("a service that does not answer, or answers an error, is down", async () => {
  const report = await buildStatusReport(
    deps({
      httpGet: async (url) => {
        if (url.includes("realtime")) return null;
        if (url.includes("grafana")) return 503;
        if (url === "http://nginx/") return 200; // not the redirect: something else answered
        return 200;
      },
    }),
  );
  assert.equal(stateOf(report, "realtime"), "down");
  assert.equal(stateOf(report, "grafana"), "down");
  assert.equal(stateOf(report, "edge"), "down");
  assert.equal(stateOf(report, "prometheus"), "up");
});

test("a check that throws never breaks the report", async () => {
  const report = await buildStatusReport(
    deps({
      checkDatabase: async () => {
        throw new Error("boom");
      },
      checkTmdb: async () => {
        throw new Error("boom");
      },
      httpGet: async () => {
        throw new Error("boom");
      },
      readBackupStatus: async () => {
        throw new Error("boom");
      },
    }),
  );
  assert.equal(stateOf(report, "web"), "up");
  for (const id of ["database", "tmdb", "realtime", "backups", "edge", "prometheus"]) {
    assert.equal(stateOf(report, id), "down", id);
  }
});

test("database error and TMDB without a token", async () => {
  const report = await buildStatusReport(
    deps({ checkDatabase: async () => "error", checkTmdb: async () => "not_configured" }),
  );
  assert.equal(stateOf(report, "database"), "down");
  assert.equal(stateOf(report, "tmdb"), "not_configured");
});

test("the report carries no error details", async () => {
  const report = await buildStatusReport(deps({ httpGet: async () => null }));
  const allowed = new Set(["id", "name", "description", "group", "state", "lastSuccessAt"]);
  for (const service of report.services) {
    for (const key of Object.keys(service)) assert.ok(allowed.has(key), key);
  }
});
