import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

// Round button with only an icon (bell, menu, close, more). Use
// iconButtonVariants() to style a <Link> the same way.
export const iconButtonVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-full transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        ghost: "bg-transparent text-text-muted hover:bg-surface-raised hover:text-text",
        outline:
          "border border-border-strong bg-surface text-text-muted hover:bg-surface-raised hover:text-text",
      },
      size: {
        // 44 px on phones (touch), compact from md up.
        sm: "size-11 md:size-(--control-sm)",
        md: "size-11 md:size-(--control-md)",
        // 44 px: minimum touch target on mobile
        touch: "size-11",
      },
    },
    defaultVariants: { variant: "ghost", size: "md" },
  },
);

// aria-label is required: it is the only text a screen reader gets.
export type IconButtonProps = Omit<ComponentProps<"button">, "aria-label"> &
  VariantProps<typeof iconButtonVariants> & { "aria-label": string };

export function IconButton({ className, variant, size, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn(iconButtonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
