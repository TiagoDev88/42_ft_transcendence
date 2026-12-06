"use client";

import type { RatingValue } from "@juno/shared";
import { Star } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

const values: RatingValue[] = [1, 2, 3, 4, 5];

function StarIcon({ filled, size }: { filled: boolean; size: number }) {
  return (
    <Star
      aria-hidden="true"
      size={size}
      strokeWidth={1.5}
      className={filled ? "fill-accent text-accent" : "text-icon-off"}
    />
  );
}

type StarRatingProps = {
  value: RatingValue | null;
  // Without onChange the stars are read-only.
  onChange?: (value: RatingValue | null) => void;
  // Name of the group for screen readers, e.g. "My rating".
  label: string;
  disabled?: boolean;
  // Why the stars are disabled, shown under them ("Add it to Watching…").
  disabledHint?: string;
  size?: "sm" | "md";
  className?: string;
};

// Whole stars from 1 to 5 (#93). Interactive: a radio group, so arrow keys
// move between stars and choose them, Home/End jump, and "Remove rating"
// clears it. Read-only: the stars with "Rated 4 out of 5" for screen readers.
export function StarRating({
  value,
  onChange,
  label,
  disabled = false,
  disabledHint,
  size = "md",
  className,
}: StarRatingProps) {
  const [hover, setHover] = useState<RatingValue | null>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const iconSize = size === "sm" ? 16 : 24;

  if (!onChange) {
    return (
      <span
        role="img"
        aria-label={value ? `Rated ${value} out of 5` : "Not rated"}
        className={cn("inline-flex items-center gap-0.5", className)}
      >
        {values.map((v) => (
          <StarIcon key={v} filled={value !== null && v <= value} size={iconSize} />
        ))}
      </span>
    );
  }

  const shown = hover ?? value;
  // The checked star is the one you Tab to; with no rating, the first one.
  const tabStop = value ?? 1;

  function choose(v: RatingValue) {
    onChange?.(v);
    refs.current[v - 1]?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, v: RatingValue) {
    const next: Record<string, number> = {
      ArrowRight: v + 1,
      ArrowUp: v + 1,
      ArrowLeft: v - 1,
      ArrowDown: v - 1,
      Home: 1,
      End: 5,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    const target = Math.min(5, Math.max(1, next[e.key])) as RatingValue;
    choose(target);
  }

  const hintId = disabled && disabledHint ? `${label.replace(/\W+/g, "-").toLowerCase()}-hint` : undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div
          role="radiogroup"
          aria-label={label}
          aria-disabled={disabled || undefined}
          aria-describedby={hintId}
          onPointerLeave={() => setHover(null)}
          className="flex items-center"
        >
          {values.map((v) => (
            <button
              key={v}
              ref={(el) => {
                refs.current[v - 1] = el;
              }}
              type="button"
              role="radio"
              aria-checked={value === v}
              aria-label={`${v} star${v > 1 ? "s" : ""}`}
              tabIndex={v === tabStop ? 0 : -1}
              disabled={disabled}
              onClick={() => choose(v)}
              onKeyDown={(e) => onKeyDown(e, v)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setHover(v)}
              className={cn(
                "flex items-center justify-center rounded-md transition-transform disabled:cursor-not-allowed disabled:opacity-50",
                size === "sm" ? "size-11 md:size-8" : "size-11",
                !disabled && "hover:scale-110 motion-reduce:hover:scale-100",
              )}
            >
              <StarIcon filled={shown !== null && v <= shown} size={iconSize} />
            </button>
          ))}
        </div>
        {value !== null && !disabled && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="h-11 text-sm text-text-muted hover:text-text md:h-auto"
          >
            Remove rating
          </button>
        )}
      </div>
      {hintId && (
        <p id={hintId} className="text-xs leading-snug text-text-subtle">
          {disabledHint}
        </p>
      )}
    </div>
  );
}
