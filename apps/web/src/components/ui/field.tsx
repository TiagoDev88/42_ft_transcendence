import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

// Ids that link a control to its hint and error, for aria-describedby.
export function fieldIds(id: string) {
  return { hint: `${id}-hint`, error: `${id}-error` };
}

export function describedBy(id: string, hint?: ReactNode, error?: ReactNode) {
  const ids = fieldIds(id);
  return [hint ? ids.hint : null, error ? ids.error : null].filter(Boolean).join(" ") || undefined;
}

// Classes shared by Input, Textarea and the Select trigger.
export const controlClasses = cn(
  "w-full rounded-sm border border-border-strong bg-surface-alt text-text transition-colors",
  "placeholder:text-text-subtle hover:border-icon-off focus-visible:border-accent",
  "disabled:cursor-not-allowed disabled:opacity-50",
  "aria-invalid:border-danger",
);

// Phones: 44 px or more to tap, and 16 px text, because iOS zooms the page
// into any field with smaller text. Compact sizes from md up.
export const controlSizes = {
  sm: "h-11 px-2.5 text-md md:h-(--control-sm) md:text-sm",
  md: "h-11 px-3 text-md md:h-(--control-md) md:text-base",
  lg: "h-(--control-lg) px-3.5 text-md md:text-base",
} as const;

export type ControlSize = keyof typeof controlSizes;

type FieldProps = {
  id: string;
  label: ReactNode;
  // Hides the label visually but keeps it for screen readers (e.g. filters
  // whose meaning is clear from the screen).
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  // Text on the right of the label, e.g. the Textarea counter.
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
};

// Label above, control, then the hint or the error message under it.
// The error comes from the shared Zod schema or the API (D-6), one per field.
export function Field({ id, label, hideLabel, hint, error, aside, className, children }: FieldProps) {
  const ids = fieldIds(id);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className={cn("flex items-baseline gap-2", hideLabel && "sr-only")}>
        <label htmlFor={id} className="text-sm font-medium text-text">
          {label}
        </label>
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
      {hint && !error && (
        <p id={ids.hint} className="text-xs leading-snug text-text-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={ids.error} className="flex items-start gap-1.5 text-xs leading-snug text-danger">
          <CircleAlert aria-hidden="true" size={14} strokeWidth={2} className="mt-px shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
