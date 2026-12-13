import "server-only";
import { readFile } from "node:fs/promises";

import { checkDatabase } from "@/lib/health";
import { tmdbGet } from "@/lib/tmdb-api/client";

// Status page (#61): is each part of JUNO up? Read by GET /api/status and the
// /status page, both behind the admin login (lib/status-auth.ts).
//
// Rules from the issue's security notes:
// - Up / down only: no versions, hostnames, IPs, error messages or stack
//   traces in the report. Reasons go to the logs (`make logs s=<service>`).
// - Cheap: every check is a liveness call with a short timeout, and the
//   whole report is cached for 15 s, so refreshing the page in a loop
//   cannot hammer the database or spend the TMDB quota.

export type ServiceState = "up" | "down" | "not_configured";
export type ServiceGroup = "app" | "monitoring";

export type ServiceStatus = {
  id: string;
  name: string;
  description: string;
  group: ServiceGroup;
  state: ServiceState;
  /** Backups only: when the last scheduled backup succeeded (ISO 8601). */
  lastSuccessAt?: string | null;
};

export type StatusReport = {
  /** When the checks ran (ISO 8601). Up to CACHE_MS older than the request. */
  checkedAt: string;
  services: ServiceStatus[];
};

const TIMEOUT_MS = 2_000;
const CACHE_MS = 15_000;
const DEFAULT_BACKUP_INTERVAL_MINUTES = 360;

// Written by the backup service (infra/backup/backup.sh), mounted read-only
// from ./backups/.status. Timestamps only.
export const BACKUP_STATUS_FILE = "/backup-status/status.json";

// Docker service names on the `backend` network (ADR-0004). Each one is the
// liveness endpoint its own healthcheck uses, never a heavy page.
const ENDPOINTS = {
  realtime: "http://realtime:4000/health",
  // Port 80 redirects every request to HTTPS: a 301 means nginx answers.
  edge: "http://nginx/",
  prometheus: "http://prometheus:9090/-/ready",
  alertmanager: "http://alertmanager:9093/-/ready",
  grafana: "http://grafana:3000/grafana/api/health",
  exporter: "http://postgres-exporter:9187/metrics",
} as const;

/** What a report needs from the outside world; replaced in the tests. */
export type StatusDeps = {
  now: () => Date;
  checkDatabase: () => Promise<"ok" | "error">;
  /** HTTP status of a GET (redirects not followed), or null if no answer. */
  httpGet: (url: string) => Promise<number | null>;
  checkTmdb: () => Promise<ServiceState>;
  /** Content of the backup status file, or null if it cannot be read. */
  readBackupStatus: () => Promise<string | null>;
  backupIntervalMinutes: number;
};

/**
 * State of the backups from the status file. Up when the last scheduled
 * attempt succeeded and the last success is not older than two intervals
 * plus 15 minutes (one missed run is tolerated, two are not). Same rule as
 * the container's healthcheck (infra/backup/healthcheck.sh).
 */
export function backupState(
  raw: string | null,
  now: Date,
  intervalMinutes: number,
): { state: ServiceState; lastSuccessAt: string | null } {
  if (!raw) return { state: "down", lastSuccessAt: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: "down", lastSuccessAt: null };
  }
  if (typeof parsed !== "object" || parsed === null) return { state: "down", lastSuccessAt: null };
  const { lastAttemptOk, lastSuccessAt } = parsed as Record<string, unknown>;

  const successTime = typeof lastSuccessAt === "string" ? Date.parse(lastSuccessAt) : NaN;
  if (Number.isNaN(successTime)) return { state: "down", lastSuccessAt: null };
  // Re-serialised from the parsed date: only a valid timestamp leaves here.
  const lastSuccessIso = new Date(successTime).toISOString();

  const maxAgeMs = (intervalMinutes * 2 + 15) * 60_000;
  const fresh = now.getTime() - successTime <= maxAgeMs;
  return { state: lastAttemptOk === true && fresh ? "up" : "down", lastSuccessAt: lastSuccessIso };
}

/** Runs every check in parallel. Never throws: a failed check is "down". */
export async function buildStatusReport(deps: StatusDeps): Promise<StatusReport> {
  const httpUp = async (url: string, expected = (status: number) => status >= 200 && status < 300) => {
    const status = await deps.httpGet(url).catch(() => null);
    return status !== null && expected(status) ? "up" : "down";
  };

  const [database, realtime, tmdb, backupRaw, edge, prometheus, alertmanager, grafana, exporter] = await Promise.all([
    deps
      .checkDatabase()
      .then((result): ServiceState => (result === "ok" ? "up" : "down"))
      .catch((): ServiceState => "down"),
    httpUp(ENDPOINTS.realtime),
    deps.checkTmdb().catch((): ServiceState => "down"),
    deps.readBackupStatus().catch(() => null),
    httpUp(ENDPOINTS.edge, (status) => status === 301),
    httpUp(ENDPOINTS.prometheus),
    httpUp(ENDPOINTS.alertmanager),
    httpUp(ENDPOINTS.grafana),
    httpUp(ENDPOINTS.exporter),
  ]);

  const now = deps.now();
  const backups = backupState(backupRaw, now, deps.backupIntervalMinutes);

  return {
    checkedAt: now.toISOString(),
    services: [
      // This code is running, so web is up.
      { id: "web", name: "Web app", description: "Pages and API", group: "app", state: "up" },
      { id: "edge", name: "HTTPS gateway", description: "Secure connection and routing", group: "app", state: edge },
      { id: "database", name: "Database", description: "Accounts, lists and messages", group: "app", state: database },
      {
        id: "realtime",
        name: "Real-time",
        description: "Chat, notifications and online status",
        group: "app",
        state: realtime,
      },
      {
        id: "tmdb",
        name: "Movie data source",
        description: "TMDB: movie details and search",
        group: "app",
        state: tmdb,
      },
      {
        id: "backups",
        name: "Backups",
        description: "Automatic database and avatar backups",
        group: "app",
        state: backups.state,
        lastSuccessAt: backups.lastSuccessAt,
      },
      {
        id: "prometheus",
        name: "Metrics",
        description: "Collects the metrics of every service",
        group: "monitoring",
        state: prometheus,
      },
      {
        id: "alertmanager",
        name: "Alerts",
        description: "Routes the alerts",
        group: "monitoring",
        state: alertmanager,
      },
      { id: "grafana", name: "Dashboards", description: "Monitoring dashboards", group: "monitoring", state: grafana },
      {
        id: "exporter",
        name: "Database metrics",
        description: "Exports database statistics",
        group: "monitoring",
        state: exporter,
      },
    ],
  };
}

async function httpGet(url: string): Promise<number | null> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "manual",
      cache: "no-store",
    });
    // Only the status matters: do not download the body (the exporter's
    // /metrics is a few hundred lines).
    await response.body?.cancel();
    return response.status;
  } catch {
    return null;
  }
}

// Through the TMDB client, the only place in `web` that calls TMDB (#172):
// it adds the token, the timeout and the metrics.
async function checkTmdb(): Promise<ServiceState> {
  if (!process.env.TMDB_READ_ACCESS_TOKEN) return "not_configured";
  try {
    await tmdbGet("/configuration");
    return "up";
  } catch {
    return "down";
  }
}

async function readBackupStatus(): Promise<string | null> {
  try {
    return await readFile(BACKUP_STATUS_FILE, "utf8");
  } catch {
    return null;
  }
}

function backupIntervalMinutes(): number {
  const value = Number(process.env.BACKUP_INTERVAL_MINUTES);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_BACKUP_INTERVAL_MINUTES;
}

// One report shared by every request for CACHE_MS. The promise is cached,
// not the result, so requests that arrive while the checks run wait for the
// same checks instead of starting new ones.
let cached: { at: number; report: Promise<StatusReport> } | null = null;

export function getStatusReport(): Promise<StatusReport> {
  const now = Date.now();
  if (!cached || now - cached.at >= CACHE_MS) {
    cached = {
      at: now,
      report: buildStatusReport({
        now: () => new Date(),
        checkDatabase,
        httpGet,
        checkTmdb,
        readBackupStatus,
        backupIntervalMinutes: backupIntervalMinutes(),
      }),
    };
  }
  return cached.report;
}
