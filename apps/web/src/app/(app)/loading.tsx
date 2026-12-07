import { Skeleton, SkeletonPoster } from "@/components/ui/skeleton";

// Same shape as the Overview while it loads: greeting, hero and stats, a row.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading the overview" className="flex flex-col gap-8 md:gap-10">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 w-full rounded-lg" />
        <div className="grid grid-cols-2 gap-2 md:gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-lg" />
          ))}
        </div>
      </div>
      <div className="flex gap-3 overflow-hidden md:grid md:grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] md:gap-4">
        {Array.from({ length: 6 }, (_, i) => (
          <SkeletonPoster key={i} className="w-31 shrink-0 md:w-auto" />
        ))}
      </div>
    </div>
  );
}
