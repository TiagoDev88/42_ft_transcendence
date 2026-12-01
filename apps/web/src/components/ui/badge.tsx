import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex h-5.5 min-w-5.5 items-center justify-center rounded-full px-2 text-xs font-semibold tabular-nums whitespace-nowrap",
  {
    variants: {
      variant: {
        // Plain counts (sidebar list counts).
        neutral: "bg-surface-raised text-text-muted",
        // Something new that needs attention (unread messages, pending requests).
        accent: "bg-accent-muted text-accent",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

export type BadgeProps = ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

// Small count or label. For a number, add the meaning for screen readers:
// <Badge variant="accent">3<span className="sr-only"> unread messages</span></Badge>
export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
