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
      // Mobile first: a little tighter on phones.
      lg: "p-4 md:p-5",
    },
  },
  defaultVariants: { variant: "default", padding: "md" },
});

// The element the card is: a plain box, or a landmark that keeps its meaning
// for screen readers (a section with a title, the table of contents, a side
// column).
type CardElement = "div" | "section" | "nav" | "aside";

export type CardProps = ComponentProps<"div"> & VariantProps<typeof cardVariants> & { as?: CardElement };

// Surface that groups related content (Overview panels, profile blocks).
export function Card({ as: Element = "div", className, variant, padding, ...props }: CardProps) {
  return <Element className={cn(cardVariants({ variant, padding }), className)} {...props} />;
}

export type PanelProps = Omit<CardProps, "title" | "as"> & {
  title: ReactNode;
  // Small link or button on the right of the title ("View all →").
  action?: ReactNode;
  // Heading level of the title, to keep the page outline right.
  headingLevel?: 2 | 3;
  // Id of the title: the panel becomes a <section> named by it, so screen
  // readers list it among the page regions.
  titleId?: string;
};

// Card with a header: serif title on the left, optional action on the right.
export function Panel({ title, action, headingLevel = 2, titleId, className, children, ...props }: PanelProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <Card
      as={titleId ? "section" : "div"}
      aria-labelledby={titleId}
      padding="lg"
      className={cn("flex flex-col gap-4", className)}
      {...props}
    >
      <div className="flex items-center gap-3">
        <Heading id={titleId} className="text-xl">
          {title}
        </Heading>
        {action && <div className="ml-auto text-sm">{action}</div>}
      </div>
      {children}
    </Card>
  );
}
