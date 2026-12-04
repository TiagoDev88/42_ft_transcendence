"use client";

import * as RadixSelect from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { controlClasses, controlSizes, describedBy, Field, type ControlSize } from "./field";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = {
  label: ReactNode;
  hideLabel?: boolean;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  error?: ReactNode;
  // Sends the value with a normal <form> submit.
  name?: string;
  required?: boolean;
  disabled?: boolean;
  size?: ControlSize;
  id?: string;
  className?: string;
};

// Single choice from a short list (filters, sorting). Radix gives the keyboard
// support (arrows, typing a letter, Esc) and the ARIA roles (D-3); the look is ours.
export function Select({
  label,
  hideLabel,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Choose…",
  hint,
  error,
  name,
  required,
  disabled,
  size = "md",
  id,
  className,
}: SelectProps) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  return (
    <Field id={triggerId} label={label} hideLabel={hideLabel} hint={hint} error={error} className={className}>
      <RadixSelect.Root
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        name={name}
        required={required}
        disabled={disabled}
      >
        <RadixSelect.Trigger
          id={triggerId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(triggerId, hint, error)}
          className={cn(
            controlClasses,
            controlSizes[size],
            "flex cursor-pointer items-center justify-between gap-2 rounded-md text-left data-placeholder:text-text-subtle",
          )}
        >
          <span className="truncate">
            <RadixSelect.Value placeholder={placeholder} />
          </span>
          <RadixSelect.Icon className="shrink-0 text-text-subtle">
            <ChevronDown aria-hidden="true" size={16} strokeWidth={1.5} />
          </RadixSelect.Icon>
        </RadixSelect.Trigger>

        <RadixSelect.Portal>
          <RadixSelect.Content
            position="popper"
            sideOffset={6}
            className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-border-strong bg-surface-raised shadow-overlay"
          >
            <RadixSelect.Viewport className="p-1">
              {options.map((option) => (
                <RadixSelect.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className="relative flex h-11 cursor-pointer md:h-(--control-sm) items-center rounded-sm pr-3 pl-8 text-sm text-text outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent-muted data-highlighted:text-accent"
                >
                  <RadixSelect.ItemIndicator className="absolute left-2.5 text-accent">
                    <Check aria-hidden="true" size={14} strokeWidth={2.5} />
                  </RadixSelect.ItemIndicator>
                  <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                </RadixSelect.Item>
              ))}
            </RadixSelect.Viewport>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>
    </Field>
  );
}
