import { Skeleton } from "@/components/ui/skeleton";

// Same shape as Messages while it loads: title and a few conversations.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading messages" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="flex flex-col gap-2 md:max-w-88">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
