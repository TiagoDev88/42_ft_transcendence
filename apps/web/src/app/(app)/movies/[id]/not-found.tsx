import { Clapperboard } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

// /movies/abc, or an id TMDB does not know (#90).
export default function MovieNotFound() {
  return (
    <div className="flex flex-1 items-center justify-center py-16">
      <EmptyState
        icon={Clapperboard}
        title="Movie not found"
        text="This movie does not exist on TMDB, or the link is wrong."
        className="w-full max-w-lg"
        action={
          <Link href="/discover" className={buttonVariants()}>
            Discover movies
          </Link>
        }
      />
    </div>
  );
}
