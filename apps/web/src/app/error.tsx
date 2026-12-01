"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

// Shown when a page throws. "Try again" renders the page again.
// The technical message stays in the console: the user gets plain words.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <EmptyState
        icon={TriangleAlert}
        headingLevel={2}
        title="Something went wrong"
        text="This page could not load. Try again, or go back to the Overview."
        className="w-full max-w-lg"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={reset}>Try again</Button>
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              Go to Overview
            </Link>
          </div>
        }
      />
    </main>
  );
}
