import { Bell, Calendar, Plus } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { SearchInput } from "@/components/ui/search-input";

import { Today } from "./today";

// Desktop top bar, on every logged-in page: date, search, notifications, Add movie.
export function TopBar() {
  return (
    <header className="flex flex-wrap items-center gap-3">
      <p className="hidden min-h-5 items-center gap-2 text-sm text-text-subtle lg:flex">
        <Calendar aria-hidden="true" size={16} strokeWidth={1.5} />
        <Today />
      </p>
      <div className="flex w-full items-center gap-2.5 lg:ml-auto lg:w-auto">
        {/* A plain GET form: Enter opens /discover?q=... even before JavaScript loads. */}
        <form action="/discover" role="search" className="min-w-0 flex-1 lg:w-70 lg:flex-none">
          <SearchInput name="q" aria-label="Search movies" placeholder="Search movies" shortcut />
        </form>
        {/* Placeholder until the notification system (bonus #142). */}
        <IconButton aria-label="Notifications" variant="outline">
          <Bell aria-hidden="true" size={18} strokeWidth={1.5} />
        </IconButton>
        <Link href="/discover" className={buttonVariants({ shape: "pill" })}>
          <Plus aria-hidden="true" size={16} strokeWidth={2} />
          Add movie
        </Link>
      </div>
    </header>
  );
}
