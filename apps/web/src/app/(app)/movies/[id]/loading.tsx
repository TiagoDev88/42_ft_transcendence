import { Skeleton } from "@/components/ui/skeleton";

// Same shape as the movie page while TMDB answers.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading movie" className="flex flex-col gap-8 md:gap-10">
      <Skeleton className="-mx-4 -mt-5 block aspect-video rounded-none md:mx-0 md:mt-0 md:aspect-auto md:h-80 md:rounded-lg" />
      <div className="relative -mt-24 flex items-end gap-4 md:-mt-40 md:gap-8 md:px-8">
        <Skeleton className="aspect-(--poster-ratio) w-28 shrink-0 rounded-md md:w-48" />
        <div className="flex flex-1 flex-col gap-3 pb-1">
          <Skeleton className="h-8 w-4/5 md:h-12" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_18rem] md:px-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-48 rounded-lg md:order-last" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </div>
    </div>
  );
}
