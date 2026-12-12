"use client";

import { LoaderCircle } from "lucide-react";

import { useSocket } from "@/lib/realtime/socket-provider";

// "Reconnecting…" while the live connection is down (#99). Nothing when it
// works: the first connection is quick and needs no message.
export function ConnectionStatus() {
  const { status } = useSocket();

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-17 z-30 flex justify-center md:top-4">
      {status === "reconnecting" && (
        <p className="flex items-center gap-2 rounded-full border border-border bg-surface-raised px-3 py-1.5 text-sm text-text shadow-md">
          <LoaderCircle aria-hidden="true" size={16} className="animate-spin text-text-subtle" />
          Reconnecting…
        </p>
      )}
    </div>
  );
}
