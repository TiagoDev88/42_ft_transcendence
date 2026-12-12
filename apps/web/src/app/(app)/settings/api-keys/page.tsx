import { MAX_API_KEYS } from "@juno/shared";
import type { Metadata } from "next";
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { ApiKeys } from "@/components/features/api-keys";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { listApiKeys } from "@/lib/api/api-keys";
import { requirePageUser } from "@/lib/api/require-user";

export const metadata: Metadata = { title: "API keys · JUNO" };

// API keys (#199, screens.md): the keys of the Public API (#15, auth D-3).
// The list is read on the server; the full key only exists in the answer
// that creates it (docs/api/api_key_routes.md).
export default async function ApiKeysPage() {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const keys = await listApiKeys(me.id);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="font-display text-3xl leading-tight font-semibold">API keys</h1>
      <SettingsTabs active="/settings/api-keys" />

      <Card as="section" padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="font-sans text-lg font-semibold">My keys</h2>
          <p className="text-sm text-text-muted">
            Use an API key to access your lists from scripts or other apps. Send it in the{" "}
            <code className="font-mono text-text">x-api-key</code> header. Limit: 60 requests per minute, shared by all
            your keys. Up to {MAX_API_KEYS} keys.
          </p>
          {/* /api/docs is a route handler (Swagger UI), not a page: no prefetch. */}
          <Link
            href="/api/docs"
            prefetch={false}
            className="inline-flex min-h-11 items-center self-start text-sm font-medium text-accent hover:underline md:min-h-0"
          >
            Read the API docs <span aria-hidden="true">→</span>
          </Link>
        </div>
        <ApiKeys keys={keys} />
      </Card>
    </div>
  );
}
