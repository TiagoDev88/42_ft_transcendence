import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { buttonVariants } from "./button";

type PaginationProps = {
  page: number;
  totalPages: number;
  // Address of a page, so the page number lives in the URL.
  hrefFor: (page: number) => string;
  className?: string;
};

const step = cn(buttonVariants({ variant: "outline" }), "h-11 gap-1.5 md:h-(--control-md)");
const off = "pointer-events-none opacity-40";

// Previous · Page 2 of 3 · Next (#92, Discover #95). Links, not buttons:
// every page has its own URL. Hidden when there is only one page.
export function Pagination({ page, totalPages, hrefFor, className }: PaginationProps) {
  if (totalPages <= 1) return null;
  const first = page <= 1;
  const last = page >= totalPages;

  return (
    <nav aria-label="Pagination" className={cn("flex items-center justify-between gap-3", className)}>
      {first ? (
        <span aria-disabled="true" className={cn(step, off)}>
          <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.5} />
          Previous
        </span>
      ) : (
        <Link href={hrefFor(page - 1)} rel="prev" className={step}>
          <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.5} />
          Previous
        </Link>
      )}
      <p aria-current="page" className="text-sm text-text-muted tabular-nums">
        Page {page} of {totalPages}
      </p>
      {last ? (
        <span aria-disabled="true" className={cn(step, off)}>
          Next
          <ChevronRight aria-hidden="true" size={16} strokeWidth={1.5} />
        </span>
      ) : (
        <Link href={hrefFor(page + 1)} rel="next" className={step}>
          Next
          <ChevronRight aria-hidden="true" size={16} strokeWidth={1.5} />
        </Link>
      )}
    </nav>
  );
}
