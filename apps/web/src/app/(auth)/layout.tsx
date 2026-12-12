import Image from "next/image";
import { Suspense } from "react";

import { AuthPosters, AuthPosterTiles } from "@/components/features/auth-posters";
import { Footer } from "@/components/layout/footer";

// Log in and Sign up (#86, #87), as in the design. Phones: a short banner on
// top, then the form. From md up: the banner becomes the left half.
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

        {/* Real posters from TMDB; empty tiles while they load or without TMDB. */}
        <Suspense fallback={<AuthPosterTiles />}>
          <AuthPosters />
        </Suspense>
        {/* The posters cover the whole banner: darken them under the logo and the
            sentence, so both stay readable. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-bg via-bg/75 to-bg/60"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-bg to-transparent md:h-36"
        />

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
