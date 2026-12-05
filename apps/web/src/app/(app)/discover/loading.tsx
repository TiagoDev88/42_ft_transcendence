import { Skeleton, SkeletonPoster } from "@/components/ui/skeleton";

// Same shape as Discover while the results load: title, search, filters, posters.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading movies" className="flex flex-col gap-5 md:gap-6">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-40" />
      </div>
      <Skeleton className="h-12 w-full rounded-md" />
      <div className="flex gap-2">
        <Skeleton className="h-11 w-28 rounded-md" />
        <Skeleton className="h-11 w-20 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] md:gap-x-4 md:gap-y-7">
        {Array.from({ length: 8 }, (_, i) => (
          <SkeletonPoster key={i} />
        ))}
      </div>
    </div>
  );
}
