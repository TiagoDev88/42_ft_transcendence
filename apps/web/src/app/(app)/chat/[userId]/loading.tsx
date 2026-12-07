import { Skeleton } from "@/components/ui/skeleton";

// Same shape as a conversation while it loads.
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading conversation"
      className="md:grid md:grid-cols-[18rem_1fr] md:gap-4 lg:grid-cols-[22rem_1fr]"
    >
      <div className="hidden flex-col gap-2 md:flex">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-lg" />
        ))}
      </div>
      <Skeleton className="fixed inset-x-0 top-15 bottom-0 z-10 rounded-none md:static md:h-[calc(100dvh-8rem)] md:min-h-96 md:w-full md:rounded-lg" />
    </div>
  );
}
