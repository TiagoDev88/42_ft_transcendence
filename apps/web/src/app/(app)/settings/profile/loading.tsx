import { Skeleton } from "@/components/ui/skeleton";

// Same shape as Edit profile while it loads: title, then the three cards.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading your profile" className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-[30rem] w-full rounded-lg" />
      <Skeleton className="h-80 w-full rounded-lg" />
      <Skeleton className="h-36 w-full rounded-lg" />
    </div>
  );
}
