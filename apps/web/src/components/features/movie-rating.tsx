"use client";

import { StarRating } from "@/components/ui/star-rating";

import type { useTracking } from "./use-tracking";

// My rating of a movie (#93), with the rule of the contract: only a movie I
// have watched, at least in part, can be rated (#161, "My ratings").
export function MovieRating({ tracking, className }: { tracking: ReturnType<typeof useTracking>; className?: string }) {
  return (
    <StarRating
      label="My rating"
      value={tracking.rating}
      onChange={tracking.rate}
      disabled={!tracking.canRate}
      disabledHint="Add it to Watching, Watched or Dropped to rate it."
      className={className}
    />
  );
}
