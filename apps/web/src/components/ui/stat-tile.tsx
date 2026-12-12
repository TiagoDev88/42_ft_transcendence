import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { cardVariants } from "./card";

type StatTileProps = {
  icon?: LucideIcon;
  value: ReactNode;
  label: ReactNode;
  // Extra line under the label ("+4 this month").
  sublabel?: ReactNode;
  className?: string;
};

// One number with its meaning (Overview, profile, stats).
// The label comes first for screen readers, the big number first on screen.
export function StatTile({ icon: Icon, value, label, sublabel, className }: StatTileProps) {
  return (
    <div className={cn(cardVariants(), "flex flex-col gap-3", className)}>
      {Icon && (
        <span className="flex size-9 items-center justify-center rounded-md bg-surface-raised text-accent">
          <Icon aria-hidden="true" size={20} strokeWidth={1.5} />
        </span>
      )}
      <dl className="flex flex-col-reverse gap-1">
        <dt className="text-sm text-text-muted">{label}</dt>
        <dd className="font-display text-3xl leading-tight font-semibold">{value}</dd>
      </dl>
      {sublabel && <p className="-mt-2 text-xs text-text-subtle">{sublabel}</p>}
    </div>
  );
}
