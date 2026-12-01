"use client";

import { Check } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { describedBy, fieldIds } from "./field";

export type CheckboxProps = Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
  // Extra line under the label.
  description?: ReactNode;
  error?: ReactNode;
};

// Native checkbox with our look (filters, "I accept the Terms" on Sign up).
// It stays a real <input>, so the keyboard (Space) and forms work as usual.
export function Checkbox({ id, label, description, error, className, ...props }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const ids = fieldIds(inputId);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-start gap-2.5">
        <span className="relative mt-0.5 flex size-4.5 shrink-0">
          <input
            id={inputId}
            type="checkbox"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(inputId, description, error)}
            className={cn(
              "peer size-full cursor-pointer appearance-none rounded-sm border border-icon-off bg-surface-alt transition-colors",
              "hover:border-text-muted checked:border-accent checked:bg-accent",
              "disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger",
            )}
            {...props}
          />
          <Check
            aria-hidden="true"
            size={14}
            strokeWidth={3}
            className="pointer-events-none absolute inset-0 m-auto text-accent-fg opacity-0 peer-checked:opacity-100"
          />
        </span>
        <span className="flex flex-col gap-0.5">
          <label htmlFor={inputId} className="cursor-pointer text-base leading-snug text-text">
            {label}
          </label>
          {description && (
            <span id={ids.hint} className="text-xs leading-snug text-text-subtle">
              {description}
            </span>
          )}
        </span>
      </div>
      {error && (
        <p id={ids.error} className="pl-7 text-xs leading-snug text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
