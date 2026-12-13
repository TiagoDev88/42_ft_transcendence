import Image from "next/image";
import Link from "next/link";

import { Footer } from "@/components/layout/footer";

// Pages anyone can open without an account: Privacy Policy, Terms of Service,
// and later log in and sign up. Logo on top, footer at the bottom.
// /status (#61) uses this layout too: it needs no user account, but it has
// its own admin login (proxy.ts).
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col px-4 md:px-10">
      <header className="flex h-16 items-center">
        <Link href="/" aria-label="JUNO, go to Overview" className="flex">
          <Image src="/brand/juno-logo-dark.svg" alt="" width={89} height={32} loading="eager" />
        </Link>
      </header>
      <main className="flex-1 py-8 md:py-12">{children}</main>
      <Footer />
    </div>
  );
}
