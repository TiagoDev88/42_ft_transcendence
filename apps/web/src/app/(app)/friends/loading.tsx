import { Skeleton } from "@/components/ui/skeleton";

// Same shape as Friends while it loads: title, add field, requests, friends.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading friends" className="flex flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-9 w-36" />
      </div>
      <Skeleton className="h-11 w-full rounded-md" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-20 w-full rounded-lg" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-28" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
