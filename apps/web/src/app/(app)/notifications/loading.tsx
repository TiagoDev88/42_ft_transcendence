import { Skeleton } from "@/components/ui/skeleton";

// Same shape as Notifications while it loads: title, the toolbar, the list.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading notifications" className="mx-auto flex w-full max-w-3xl flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-9 w-44" />
      </div>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-9 w-full rounded-md" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
