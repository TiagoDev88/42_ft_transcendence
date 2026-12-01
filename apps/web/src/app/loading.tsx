import { Skeleton, SkeletonPoster } from "@/components/ui/skeleton";

// Shown while a page loads, until a page has its own loading.tsx.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex w-full flex-col gap-8 px-4 py-10 md:px-10">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-64 max-w-full" />
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] gap-x-4 gap-y-7">
        {Array.from({ length: 6 }, (_, i) => (
          <SkeletonPoster key={i} />
        ))}
      </div>
    </div>
  );
}
