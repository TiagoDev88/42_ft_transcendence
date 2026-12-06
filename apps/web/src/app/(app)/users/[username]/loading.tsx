import { Skeleton, SkeletonPoster } from "@/components/ui/skeleton";

// Same shape as a profile while it loads: header, three stats, tabs, posters.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading profile" className="flex flex-col gap-6 md:gap-8">
      <div className="flex flex-col items-center gap-4 md:flex-row md:items-end md:gap-6">
        <Skeleton className="size-(--avatar-xl) rounded-full md:size-(--avatar-2xl)" />
        <div className="flex flex-col items-center gap-2 md:items-start">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 md:gap-4">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-11 w-full rounded-md" />
      <div className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] md:gap-x-4 md:gap-y-7">
        {Array.from({ length: 6 }, (_, i) => (
          <SkeletonPoster key={i} />
        ))}
      </div>
    </div>
  );
}
