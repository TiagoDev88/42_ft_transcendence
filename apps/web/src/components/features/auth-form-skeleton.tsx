import { Skeleton } from "@/components/ui/skeleton";

// Log in and Sign up while the session is checked (#28): heading, the
// fields and the button. The banner stays (it is the layout).
export function AuthFormSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-5 w-72 max-w-full" />
      </div>
      <div className="flex flex-col gap-4">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-11 w-full rounded-md" />
          </div>
        ))}
      </div>
      <Skeleton className="h-12 w-full rounded-md" />
    </div>
  );
}
