import { Film } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { requirePageUser } from "@/lib/api/require-user";

// Placeholder for the Overview home page (#80), inside the app shell.
export default async function Home() {
  await requirePageUser();
  return (
    <div className="flex flex-col gap-8">
      <SectionHeader as="h1" eyebrow="Overview" title="Every movie you watch, in one place." />
      <EmptyState
        icon={Film}
        title="Start your library"
        text="Find a movie and add it to one of your lists."
        action={
          <Link href="/discover" className={buttonVariants()}>
            Discover movies
          </Link>
        }
      />
    </div>
  );
}
