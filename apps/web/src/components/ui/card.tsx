import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

export const cardVariants = cva("rounded-lg border border-border bg-surface", {
  variants: {
    variant: {
      default: "",
      // For a card that is a link or a button as a whole: hover and focus show it.
      interactive:
        "transition-colors hover:border-border-strong hover:bg-surface-raised focus-within:border-border-strong",
    },
    padding: {
      none: "",
      md: "p-4",
      lg: "p-5",
    },
  },
  defaultVariants: { variant: "default", padding: "md" },
});

export type CardProps = ComponentProps<"div"> & VariantProps<typeof cardVariants>;

// Surface that groups related content (Overview panels, profile blocks).
export function Card({ className, variant, padding, ...props }: CardProps) {
  return <div className={cn(cardVariants({ variant, padding }), className)} {...props} />;
}

export type PanelProps = Omit<CardProps, "title"> & {
  title: ReactNode;
  // Small link or button on the right of the title ("View all →").
  action?: ReactNode;
  // Heading level of the title, to keep the page outline right.
  headingLevel?: 2 | 3;
};

// Card with a header: serif title on the left, optional action on the right.
export function Panel({ title, action, headingLevel = 2, className, children, ...props }: PanelProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <Card padding="lg" className={cn("flex flex-col gap-4", className)} {...props}>
      <div className="flex items-center gap-3">
        <Heading className="text-xl">{title}</Heading>
        {action && <div className="ml-auto text-sm">{action}</div>}
      </div>
      {children}
    </Card>
  );
}
