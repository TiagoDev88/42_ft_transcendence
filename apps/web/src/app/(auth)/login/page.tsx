import { safeNextPath } from "@juno/shared";
import type { Metadata } from "next";
import Link from "next/link";

import { AuthHeading, authHref } from "@/components/features/auth-switch";
import { LoginForm } from "@/components/features/login-form";
import { SignInWith42 } from "@/components/features/sign-in-with-42";
import { redirectIfLoggedIn } from "@/lib/api/require-user";
import { intra42Enabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Log in · JUNO" };

// Codes Better Auth puts in /login?error= when the 42 login fails (onAPIError
// in lib/auth.ts). Anything else gets the general message. A Map, not an
// object: ?error=constructor must not find a built-in member.
const oauthErrors = new Map<string, string>([
  ["account_not_linked", "This email already has a JUNO account. Log in with your email and password."],
  ["access_denied", "The 42 login was cancelled."],
  ["account_already_linked_to_different_user", "This 42 account is already linked to another JUNO account."],
]);
const oauthErrorFallback = "Could not log in with 42. Try again.";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  // Already logged in: go to Overview (#178).
  await redirectIfLoggedIn();
  // Where to go after logging in: only a path of our own site (open redirect,
  // docs/auth/protecting_routes.md).
  const { next: rawNext, error: rawError } = await searchParams;
  const next = safeNextPath(typeof rawNext === "string" ? rawNext : null);
  const oauthError =
    typeof rawError === "string" && rawError ? (oauthErrors.get(rawError) ?? oauthErrorFallback) : null;

  return (
    <>
      <AuthHeading title="Welcome back" text="Log in to pick up where you left off." />
      {oauthError && (
        <p role="alert" className="rounded-md border border-danger-muted bg-danger-muted px-3 py-2.5 text-sm text-text">
          {oauthError}
        </p>
      )}
      <LoginForm next={next} />
      {intra42Enabled && <SignInWith42 next={next} />}
      <p className="text-center text-sm text-text-muted">
        New to JUNO? <Link href={authHref("/register", next)}>Create an account</Link>
      </p>
    </>
  );
}
