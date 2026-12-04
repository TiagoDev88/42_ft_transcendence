"use client";

import { useId, useState, type ChangeEvent, type ComponentProps, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { controlClasses, describedBy, Field } from "./field";

export type TextareaProps = ComponentProps<"textarea"> & {
  label: ReactNode;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
};

// Multi-line text (bio in Settings). With maxLength it shows a counter, e.g. "12 / 160".
export function Textarea({
  id,
  label,
  hideLabel,
  hint,
  error,
  maxLength,
  rows = 4,
  value,
  defaultValue,
  onChange,
  className,
  ...props
}: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const counterId = `${fieldId}-count`;
  const [innerLength, setInnerLength] = useState(String(defaultValue ?? "").length);
  const length = value !== undefined ? String(value).length : innerLength;

  function handleChange(e: ChangeEvent<HTMLTextAreaElement>) {
    setInnerLength(e.target.value.length);
    onChange?.(e);
  }

  const counter = maxLength ? (
    <span
      id={counterId}
      className={cn("text-xs tabular-nums", length >= maxLength ? "text-danger" : "text-text-subtle")}
    >
      {length} / {maxLength}
      <span className="sr-only"> characters</span>
    </span>
  ) : null;

  return (
    <Field
      id={fieldId}
      label={label}
      hideLabel={hideLabel}
      hint={hint}
      error={error}
      aside={counter}
      className={className}
    >
      <textarea
        id={fieldId}
        rows={rows}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        onChange={handleChange}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [describedBy(fieldId, hint, error), maxLength ? counterId : null].filter(Boolean).join(" ") ||
          undefined
        }
        className={cn(controlClasses, "resize-y px-3 py-2.5 text-md leading-relaxed md:text-base")}
        {...props}
      />
    </Field>
  );
}
