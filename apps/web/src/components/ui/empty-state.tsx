import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon?: LucideIcon;
  title: ReactNode;
  text?: ReactNode;
  // Next step for the user, e.g. a Button or a Link styled with buttonVariants.
  action?: ReactNode;
  // Heading level of the title, to keep the page outline right.
  headingLevel?: 2 | 3;
  className?: string;
};

// Shown instead of a list or grid when it has nothing (empty list, no results,
// no requests). Always says what to do next when there is something to do.
export function EmptyState({ icon: Icon, title, text, action, headingLevel = 2, className }: EmptyStateProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-10 text-center",
        className,
      )}
    >
      {Icon && (
        <span className="flex size-12 items-center justify-center rounded-full bg-surface-raised text-text-muted">
          <Icon aria-hidden="true" size={24} strokeWidth={1.5} />
        </span>
      )}
      <Heading className="text-xl">{title}</Heading>
      {text && <p className="max-w-sm leading-snug text-text-muted">{text}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
