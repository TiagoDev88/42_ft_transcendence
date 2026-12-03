import type { Metadata } from "next";
import Link from "next/link";

import { AuthHeading, AuthSwitch } from "@/components/features/auth-switch";
import { RegisterForm } from "@/components/features/register-form";
import { redirectIfLoggedIn } from "@/lib/api/require-user";

export const metadata: Metadata = { title: "Sign up · JUNO" };

export default async function RegisterPage() {
  // Already logged in: go to Overview (#178).
  await redirectIfLoggedIn();

  return (
    <>
      <AuthHeading title="Create your account" text="It takes less than a minute." />
      <AuthSwitch current="register" />
      <RegisterForm />
      <p className="text-center text-sm text-text-muted">
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </>
  );
}
