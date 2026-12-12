import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionHeaderProps = {
  // Small accent label above the title ("MY LISTS", "IN MOTION").
  eyebrow?: ReactNode;
  title: ReactNode;
  // Optional link on the right, e.g. { href: "/lists", label: "Browse" }.
  action?: { href: string; label: string };
  // h1 for the page title, h2 for sections.
  as?: "h1" | "h2";
  description?: ReactNode;
  className?: string;
};

// Title of a page or of a section: eyebrow + serif title + optional "Browse →" link.
export function SectionHeader({
  eyebrow,
  title,
  action,
  as: Heading = "h2",
  description,
  className,
}: SectionHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end gap-x-4 gap-y-2", className)}>
      <div className="flex min-w-0 flex-col gap-1.5">
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <Heading className={Heading === "h1" ? "text-3xl md:text-4xl" : "text-2xl"}>{title}</Heading>
        {description && <p className="leading-snug text-text-muted">{description}</p>}
      </div>
      {action && (
        <Link href={action.href} className="ml-auto flex items-center gap-1.5 text-sm font-medium">
          {action.label}
          <ArrowRight aria-hidden="true" size={16} strokeWidth={1.5} />
        </Link>
      )}
    </div>
  );
}
