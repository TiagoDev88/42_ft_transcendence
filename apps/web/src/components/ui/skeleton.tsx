import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

// Grey shape that stands in for content while it loads. Give it the size of
// the real content so nothing jumps when the data arrives.
export function Skeleton({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn("block animate-pulse rounded-sm bg-surface-raised motion-reduce:animate-none", className)}
      {...props}
    />
  );
}

// Poster + title + year, same size as a MovieCard.
export function SkeletonPoster({ className }: { className?: string }) {
  return (
    <span className={cn("flex flex-col gap-2", className)}>
      <Skeleton className="aspect-(--poster-ratio) w-full rounded-md" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-2.5 w-1/2" />
    </span>
  );
}

// Avatar + two lines, same size as a list row (friends, activity).
export function SkeletonRow({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-3 rounded-lg border border-border p-2.5", className)}>
      <Skeleton className="size-9 shrink-0 rounded-full" />
      <span className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-2.5 w-2/5" />
      </span>
    </span>
  );
}
