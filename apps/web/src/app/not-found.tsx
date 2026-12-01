import { Clapperboard } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

// Unknown address, or notFound() called by a page (movie or user that does not exist).
export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <EmptyState
        icon={Clapperboard}
        title="Page not found"
        text="This page does not exist or was moved."
        className="w-full max-w-lg"
        action={
          <Link href="/" className={buttonVariants()}>
            Go to Overview
          </Link>
        }
      />
    </main>
  );
}
