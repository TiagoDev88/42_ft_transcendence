import { safeNextPath } from "@juno/shared";
import type { Metadata } from "next";
import Link from "next/link";

import { AuthHeading, AuthSwitch, authHref } from "@/components/features/auth-switch";
import { RegisterForm } from "@/components/features/register-form";
import { SignInWith42 } from "@/components/features/sign-in-with-42";
import { redirectIfLoggedIn } from "@/lib/api/require-user";
import { intra42Enabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign up · JUNO" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  // Already logged in: go to Overview (#178).
  await redirectIfLoggedIn();
  // Where to go after signing up, as on /login: only a path of our own site.
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(typeof rawNext === "string" ? rawNext : null);

  return (
    <>
      <AuthHeading title="Create your account" text="It takes less than a minute." />
      <AuthSwitch current="register" next={next} />
      <RegisterForm next={next} />
      {intra42Enabled && <SignInWith42 next={next} signUp />}
      <p className="text-center text-sm text-text-muted">
        Already have an account? <Link href={authHref("/login", next)}>Log in</Link>
      </p>
    </>
  );
}
