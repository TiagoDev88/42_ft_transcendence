import { safeNextPath } from "@juno/shared";
import type { Metadata } from "next";
import Link from "next/link";

import { AuthHeading, AuthSwitch, authHref } from "@/components/features/auth-switch";
import { LoginForm } from "@/components/features/login-form";
import { redirectIfLoggedIn } from "@/lib/api/require-user";

export const metadata: Metadata = { title: "Log in · JUNO" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  // Already logged in: go to Overview (#178).
  await redirectIfLoggedIn();
  // Where to go after logging in: only a path of our own site (open redirect,
  // docs/auth/protecting_routes.md).
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(typeof rawNext === "string" ? rawNext : null);

  return (
    <>
      <AuthHeading title="Welcome back" text="Log in to pick up where you left off." />
      <AuthSwitch current="login" next={next} />
      <LoginForm next={next} />
      <p className="text-center text-sm text-text-muted">
        New to JUNO? <Link href={authHref("/register", next)}>Create an account</Link>
      </p>
    </>
  );
}
