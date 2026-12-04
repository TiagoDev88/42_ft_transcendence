import Link from "next/link";

import { cn } from "@/lib/utils";

const items = [
  { key: "login", label: "Log in", href: "/login" },
  { key: "register", label: "Sign up", href: "/register" },
] as const;

// /login or /register, keeping where to go afterwards (?next=), so someone
// sent to log in from a private page lands back on it after signing up too.
// `next` must already have gone through safeNextPath.
export function authHref(path: "/login" | "/register", next: string): string {
  return next === "/" ? path : `${path}?next=${encodeURIComponent(next)}`;
}

// Segmented control between the two pages, as in the design. They are links,
// not tabs: each form has its own address (/login, /register).
export function AuthSwitch({ current, next }: { current: "login" | "register"; next: string }) {
  return (
    <nav aria-label="Log in or sign up">
      <ul className="grid grid-cols-2 gap-1 rounded-lg border border-border-strong bg-surface p-1">
        {items.map((item) => {
          const active = item.key === current;
          return (
            <li key={item.key}>
              <Link
                href={authHref(item.href, next)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center justify-center rounded-md text-base transition-colors md:h-(--control-md)",
                  active
                    ? "bg-surface-raised font-semibold text-text hover:text-text"
                    : "font-medium text-text-muted hover:text-text",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function AuthHeading({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-3xl">{title}</h1>
      <p className="text-base text-text-muted">{text}</p>
    </div>
  );
}
