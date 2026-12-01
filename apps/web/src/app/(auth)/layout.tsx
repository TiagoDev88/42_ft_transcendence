import Image from "next/image";

import { Footer } from "@/components/layout/footer";
import { cn } from "@/lib/utils";

// Decorative poster tiles, in the list colours, with every second one lower.
const tiles = [
  "from-success-muted",
  "from-accent-muted",
  "from-surface-raised",
  "from-danger-muted",
  "from-accent-muted",
  "from-success-muted",
  "from-danger-muted",
  "from-surface-raised",
];

// Log in and Sign up (#86, #87), as in the design. Phones: a short banner on
// top, then the form. From md up: the banner becomes the left half.
// TODO(#39): send a logged-in user to / instead of showing these pages.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col md:flex-row">
      <section className="relative flex h-56 shrink-0 flex-col justify-between overflow-hidden border-b border-border bg-radial-[at_20%_10%] from-accent-muted via-surface-alt to-bg p-5 md:h-auto md:flex-1 md:border-r md:border-b-0 md:p-12">
        <Image
          src="/brand/juno-logo-dark.svg"
          alt="JUNO"
          width={89}
          height={32}
          loading="eager"
          className="relative z-10 self-start md:h-11 md:w-auto"
        />

        <div
          aria-hidden="true"
          className="absolute top-5 -right-8 grid w-75 -rotate-6 grid-cols-4 gap-2.5 opacity-75 md:static md:w-full md:max-w-130 md:-rotate-4 md:gap-3.5 md:opacity-100"
        >
          {tiles.map((from, i) => (
            <span
              key={i}
              className={cn(
                "aspect-(--poster-ratio) rounded-md border border-poster-border bg-linear-to-br to-bg shadow-poster",
                from,
                i % 2 === 1 && "mt-5 md:mt-7",
              )}
            />
          ))}
        </div>

        <div className="relative z-10 flex max-w-60 flex-col gap-3 md:max-w-115">
          <p className="font-display text-2xl leading-tight font-semibold md:text-4xl">
            Every movie you watch, in one place.
          </p>
          <p className="hidden text-md leading-relaxed text-text-muted md:block">
            Keep your lists, rate what you watch and see what your friends are watching, live.
          </p>
        </div>
      </section>

      <div className="flex flex-1 flex-col px-5 md:items-center md:justify-center md:px-12">
        <main className="flex w-full max-w-form flex-1 flex-col gap-6 py-6 md:flex-none md:py-12">{children}</main>
        <Footer className="w-full max-w-form md:border-t-0" />
      </div>
    </div>
  );
}
