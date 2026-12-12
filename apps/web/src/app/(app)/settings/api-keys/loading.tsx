import { Skeleton } from "@/components/ui/skeleton";

// Same shape as API keys while it loads: title, tabs, then the keys card.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading your API keys" className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-11 w-64" />
      <Skeleton className="h-96 w-full rounded-lg" />
    </div>
  );
}
