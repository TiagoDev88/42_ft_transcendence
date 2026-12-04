import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

// Button styles (D-4). Use buttonVariants() to style a <Link> as a button:
// <Link href="/discover" className={buttonVariants({ variant: "primary" })}>
export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress",
  {
    variants: {
      variant: {
        // Main action of a screen: one per area.
        primary: "bg-accent text-accent-fg hover:bg-accent-hover hover:text-accent-fg",
        // Secondary action next to a primary one (Cancel, Edit profile).
        outline:
          "border border-border-strong bg-transparent text-text hover:bg-surface-raised hover:text-text",
        // Low-emphasis action inside a row or a card (Cancel request, Clear).
        ghost: "bg-transparent text-text-muted hover:bg-surface-raised hover:text-text",
        // Destructive action (Remove friend, Remove from lists). Ask first in a Modal.
        danger:
          "border border-danger-muted bg-danger-muted text-danger hover:border-danger hover:text-danger",
      },
      size: {
        // 44 px on phones (touch), compact from md up.
        sm: "h-11 px-3 text-sm md:h-(--control-sm)",
        md: "h-11 px-4 text-sm md:h-(--control-md)",
        lg: "h-(--control-lg) px-5 text-base",
      },
      shape: {
        default: "rounded-md",
        pill: "rounded-full",
      },
    },
    defaultVariants: { variant: "primary", size: "md", shape: "default" },
  },
);

export type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    // Shows a spinner and blocks new clicks while an action runs.
    loading?: boolean;
  };

// Put an icon before the text as a child: <Button><Plus aria-hidden />Add movie</Button>
export function Button({
  className,
  variant,
  size,
  shape,
  loading = false,
  disabled,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, shape }), className)}
      {...props}
    >
      {loading && (
        <LoaderCircle aria-hidden="true" size={16} strokeWidth={2} className="animate-spin motion-reduce:animate-none" />
      )}
      {children}
    </button>
  );
}
