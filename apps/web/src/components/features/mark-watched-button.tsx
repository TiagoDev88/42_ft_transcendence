"use client";

import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";

import { useTracking, type TrackedMovie } from "./use-tracking";

// "Mark as watched" on the Overview hero (#80): moves the movie to Watched,
// with the same instant update, toast and Undo as the list selector (#91).
export function MarkWatchedButton({ movie, className }: { movie: TrackedMovie; className?: string }) {
  const tracking = useTracking(movie);
  const done = tracking.status === "watched";
  return (
    <Button
      variant={done ? "outline" : "primary"}
      disabled={done}
      onClick={() => void tracking.moveTo("watched")}
      className={className}
    >
      <Check aria-hidden="true" size={16} strokeWidth={2} />
      {done ? "Watched" : "Mark as watched"}
    </Button>
  );
}
