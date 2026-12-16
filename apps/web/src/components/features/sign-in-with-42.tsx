"use client";

import { FORM_ERROR_KEY } from "@juno/shared";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { startSignInWith42 } from "@/lib/api/auth";

// "Continue with 42" under the Log in and Sign up forms (bonus #124, backend
// #126). Shown only when the server has the 42 app set up (intra42Enabled).
// The same button logs in and signs up: the first 42 login creates the account,
// on /login too. So both pages show the Terms notice under it.
export function SignInWith42({ next }: { next: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  // Back from the 42 page: the browser can restore this page as it was (the
  // back/forward cache), with the button still busy. Make it usable again.
  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) setBusy(false);
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  async function onClick() {
    setBusy(true);
    const result = await startSignInWith42(next);
    if (result.ok) {
      // Leaves JUNO for the 42 login page: the button stays busy until it opens.
      window.location.assign(result.url);
      return;
    }
    setBusy(false);
    toast({ variant: "error", title: result.errors[FORM_ERROR_KEY] ?? "Something went wrong" });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 text-xs text-text-subtle" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
      <Button type="button" variant="outline" size="lg" loading={busy} onClick={onClick} className="w-full">
        {busy ? (
          "Opening 42…"
        ) : (
          // The logo is the "42" of the label: screen readers read "Continue with 42".
          <>
            Continue with <FortyTwoLogo />
            <span className="sr-only">42</span>
          </>
        )}
      </Button>
      {/* A first 42 login creates the account without the sign-up checkbox:
          this is where the user is told about the Terms and the Privacy Policy. */}
      <p className="text-center text-xs text-text-subtle">
        By continuing with 42 you agree to the <Link href="/terms">Terms of Service</Link> and the{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </div>
  );
}

// The 42 logo, drawn in the text colour (currentColor), so it follows the button.
// Also used by "Link 42" in Edit profile (#259).
export function FortyTwoLogo() {
  return (
    <svg viewBox="0 0 137.5 96.5" aria-hidden="true" className="h-5 w-auto" fill="currentColor">
      <polygon points="0 74.5 50.7 74.5 50.7 96.5 76 96.5 76 56.8 25.3 56.8 76 0 50.7 0 0 56.8" />
      <polygon points="86.9 24.6 112.2 0 86.9 0" />
      <polygon points="112.2 24.6 86.9 49.6 86.9 74.2 112.2 74.2 112.2 49.6 137.5 24.6 137.5 0 112.2 0" />
      <polygon points="137.5 49.6 112.2 74.2 137.5 74.2" />
    </svg>
  );
}
