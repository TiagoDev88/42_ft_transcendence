import { Skeleton } from "@/components/ui/skeleton";

// Same shape as Stats while it loads: title, period tabs, the four tiles,
// the chart, then Top genres and My ratings (side by side from lg up).
export default function Loading() {
  return (
    <div role="status" aria-label="Loading stats" className="flex flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-9 w-28" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-11 w-full max-w-md" />
      <div className="grid grid-cols-2 gap-2 md:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-lg" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-48 w-full rounded-lg" />
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    </div>
  );
}
