"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FORM_ERROR_KEY, safeNextPath, signInSchema, type SignInInput } from "@juno/shared";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { signIn } from "@/lib/api/auth";

// Log in (#87). Rules come from the shared schema (#40), the same the server uses.
export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInInput>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });

  async function onSubmit(values: SignInInput) {
    const result = await signIn(values);
    if (result.ok) {
      // Only a path of our own site (open redirect, docs/auth/protecting_routes.md).
      router.replace(safeNextPath(next));
      router.refresh();
      return;
    }
    let focused = false;
    for (const field of ["email", "password"] as const) {
      const message = result.errors[field];
      if (!message) continue;
      setError(field, { message }, { shouldFocus: !focused });
      focused = true;
    }
    const formError = result.errors[FORM_ERROR_KEY];
    if (formError) toast({ variant: "error", title: formError });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder="name@example.com"
        size="lg"
        error={errors.email?.message}
        {...register("email")}
      />
      <Input
        label="Password"
        type="password"
        autoComplete="current-password"
        size="lg"
        error={errors.password?.message}
        {...register("password")}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="mt-1 w-full">
        {isSubmitting ? "Logging in…" : "Log in"}
      </Button>
      {/* Space for "Continue with Google / 42" (bonus #124). */}
    </form>
  );
}
