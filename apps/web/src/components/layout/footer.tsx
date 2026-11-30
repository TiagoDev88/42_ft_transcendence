import Link from "next/link";

import { cn } from "@/lib/utils";

// On every page, logged in or not: the subject requires the Privacy Policy and
// Terms of Service to be easy to reach (#26).
export function Footer({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        "flex flex-wrap items-center gap-4 border-t border-border py-5 text-xs text-text-subtle",
        className,
      )}
    >
      <span>© 2026 JUNO</span>
      <nav aria-label="Legal" className="flex flex-wrap gap-5 sm:ml-auto">
        <Link href="/privacy" className="text-text-muted hover:text-text">
          Privacy Policy
        </Link>
        <Link href="/terms" className="text-text-muted hover:text-text">
          Terms of Service
        </Link>
      </nav>
    </footer>
  );
}
