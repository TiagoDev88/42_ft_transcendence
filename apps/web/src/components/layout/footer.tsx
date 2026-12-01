import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

// On every page, logged in or not: the subject requires the Privacy Policy and
// Terms of Service to be easy to reach (#26). TMDB's terms ask for their
// notice wherever their data is used (docs/tmdb/using_tmdb.md, section 7).
export function Footer({ className }: { className?: string }) {
  return (
    <footer
      className={cn("flex flex-col gap-3 border-t border-border py-5 text-xs text-text-subtle", className)}
    >
      <div className="flex flex-wrap items-center gap-4">
        <span>© 2026 JUNO</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-5 sm:ml-auto">
          <Link href="/design-system" className="text-text-muted hover:text-text">
            Design system
          </Link>
          <Link href="/privacy" className="text-text-muted hover:text-text">
            Privacy Policy
          </Link>
          <Link href="/terms" className="text-text-muted hover:text-text">
            Terms of Service
          </Link>
        </nav>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* Official logo from themoviedb.org/about/logos-attribution, kept smaller than ours. */}
        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" className="flex shrink-0">
          <Image src="/brand/tmdb-logo.svg" alt="TMDB" width={92} height={12} />
        </a>
        <p className="leading-snug">
          This product uses the TMDB API but is not endorsed, certified, or otherwise approved by TMDB.
        </p>
      </div>
    </footer>
  );
}
