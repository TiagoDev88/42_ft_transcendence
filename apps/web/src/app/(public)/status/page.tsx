import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { Panel } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { getStatusReport, type ServiceState, type ServiceStatus } from "@/lib/status";
import { isStatusAuthorized } from "@/lib/status-auth";
import { cn } from "@/lib/utils";

import { AutoRefresh } from "./auto-refresh";

export const metadata: Metadata = {
  title: "System status · JUNO",
  robots: { index: false, follow: false },
};

const REFRESH_SECONDS = 30;

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC",
});

const stateLabel: Record<ServiceState, string> = {
  up: "Up",
  down: "Down",
  not_configured: "Not configured",
};

const stateStyle: Record<ServiceState, { badge: string; dot: string }> = {
  up: { badge: "bg-success-muted text-success", dot: "bg-success" },
  down: { badge: "bg-danger-muted text-danger", dot: "bg-danger" },
  not_configured: { badge: "bg-surface-raised text-text-muted", dot: "bg-icon-off" },
};

// Colour is never the only signal: the state is always written.
function StateBadge({ state }: { state: ServiceState }) {
  const style = stateStyle[state];
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center gap-1.5 rounded-sm px-2 text-2xs font-semibold whitespace-nowrap",
        style.badge,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", style.dot)} />
      {stateLabel[state]}
    </span>
  );
}

function ServiceRow({ service }: { service: ServiceStatus }) {
  return (
    <li className="flex items-center gap-4 border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">{service.name}</span>
        <span className="text-sm text-text-muted">{service.description}</span>
        {service.id === "backups" && (
          <span className="text-sm text-text-muted">
            Last backup:{" "}
            {service.lastSuccessAt ? `${dateTime.format(new Date(service.lastSuccessAt))} UTC` : "none yet"}
          </span>
        )}
      </div>
      <div className="ml-auto">
        <StateBadge state={service.state} />
      </div>
    </li>
  );
}

// System status (#61): one line per service, up or down, behind the admin
// login (proxy.ts). Data from lib/status.ts, refreshed every 30 s.
export default async function StatusPage() {
  await connection();
  // Second check after proxy.ts. notFound() rather than a 401: a page cannot
  // send a status code; the proxy is the one that asks for the login.
  if (!isStatusAuthorized((await headers()).get("authorization"))) {
    notFound();
  }

  const report = await getStatusReport();
  const down = report.services.filter((service) => service.state === "down").length;
  const app = report.services.filter((service) => service.group === "app");
  const monitoring = report.services.filter((service) => service.group === "monitoring");

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <AutoRefresh seconds={REFRESH_SECONDS} />
      <SectionHeader
        as="h1"
        eyebrow="System"
        title={down === 0 ? "All systems up" : `${down} ${down === 1 ? "service is" : "services are"} down`}
        description={`Checked ${dateTime.format(new Date(report.checkedAt))} UTC. Refreshes every ${REFRESH_SECONDS} s.`}
      />
      <Panel title="Application" titleId="status-app">
        <ul>
          {app.map((service) => (
            <ServiceRow key={service.id} service={service} />
          ))}
        </ul>
      </Panel>
      <Panel title="Monitoring" titleId="status-monitoring">
        <ul>
          {monitoring.map((service) => (
            <ServiceRow key={service.id} service={service} />
          ))}
        </ul>
      </Panel>
    </div>
  );
}
