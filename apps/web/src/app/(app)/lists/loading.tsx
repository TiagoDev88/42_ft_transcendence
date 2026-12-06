import { Skeleton, SkeletonPoster } from "@/components/ui/skeleton";

// Same shape as My lists while the list loads: title, tabs, then rows on
// phones and posters from md up.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading your list" className="flex flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-48" />
      </div>
      <Skeleton className="h-11 w-full rounded-md" />
      <div className="flex flex-col gap-3 md:hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-lg" />
        ))}
      </div>
      <div className="hidden grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] gap-x-4 gap-y-7 md:grid">
        {Array.from({ length: 8 }, (_, i) => (
          <SkeletonPoster key={i} />
        ))}
      </div>
    </div>
  );
}
