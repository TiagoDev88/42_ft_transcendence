"use client";

import { useId, type ComponentProps, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { controlClasses, controlSizes, describedBy, Field, type ControlSize } from "./field";

export type InputProps = Omit<ComponentProps<"input">, "size"> & {
  label: ReactNode;
  hideLabel?: boolean;
  hint?: ReactNode;
  // Message under the field. Also marks the field as invalid.
  error?: ReactNode;
  size?: ControlSize;
  type?: "text" | "email" | "password" | "url" | "tel" | "number";
};

// Text field with its label and error message (Log in, Sign up, Settings).
// Works with react-hook-form: <Input label="Email" {...register("email")} error={errors.email?.message} />
export function Input({
  id,
  label,
  hideLabel,
  hint,
  error,
  size = "md",
  type = "text",
  className,
  ...props
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field id={inputId} label={label} hideLabel={hideLabel} hint={hint} error={error} className={className}>
      <input
        id={inputId}
        type={type}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(inputId, hint, error)}
        className={cn(controlClasses, controlSizes[size])}
        {...props}
      />
    </Field>
  );
}
