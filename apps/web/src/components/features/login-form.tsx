"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FORM_ERROR_KEY, signInSchema, type SignInInput } from "@juno/shared";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { signIn } from "@/lib/api/auth";

// Log in (#87). Rules come from the shared schema (#40), the same the server uses.
// `next`: where to go after logging in, already checked by safeNextPath.
export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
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
      router.replace(next);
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
    // An error under a field this form does not have: still say something.
    else if (!focused) toast({ variant: "error", title: "Something went wrong", description: "Try again." });
  }

  return (
    // method="post": if Enter is pressed before JavaScript loads, the browser
    // sends the form itself. With GET the password would end up in the URL.
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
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
