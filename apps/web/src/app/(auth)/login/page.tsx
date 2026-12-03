import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthHeading, AuthSwitch } from "@/components/features/auth-switch";
import { LoginForm } from "@/components/features/login-form";
import { redirectIfLoggedIn } from "@/lib/api/require-user";

export const metadata: Metadata = { title: "Log in · JUNO" };

export default async function LoginPage() {
  // Already logged in: go to Overview (#178).
  await redirectIfLoggedIn();

  return (
    <>
      <AuthHeading title="Welcome back" text="Log in to pick up where you left off." />
      <AuthSwitch current="login" />
      {/* The form reads ?next= (where to go after logging in), which needs a Suspense boundary. */}
      <Suspense>
        <LoginForm />
      </Suspense>
      <p className="text-center text-sm text-text-muted">
        New to JUNO? <Link href="/register">Create an account</Link>
      </p>
    </>
  );
}
