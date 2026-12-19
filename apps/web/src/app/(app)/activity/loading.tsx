import { Skeleton } from "@/components/ui/skeleton";

// Same shape as Activity while it loads: title, then the Latest panel and,
// from lg up, the Online now panel beside it.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading activity" className="flex flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-40 w-full rounded-lg" />
      </div>
    </div>
  );
}
