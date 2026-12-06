"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FORM_ERROR_KEY, signUpFormSchema } from "@juno/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { signUp } from "@/lib/api/auth";

// The shared sign up form schema (#40) plus the Terms checkbox, which only
// exists in the browser: the server does not store it.
const registerFormSchema = z.intersection(
  signUpFormSchema,
  z.object({
    acceptTerms: z.literal(true, { error: "Accept the Terms of Service and the Privacy Policy to continue" }),
  }),
);

type RegisterFormInput = z.input<typeof registerFormSchema>;
type RegisterFormValues = z.output<typeof registerFormSchema>;

const fields = ["username", "email", "password", "confirmPassword"] as const;

// Sign up (#86). Errors from the server (409: username or email taken) go
// under their field; anything else goes in a toast. `next`: where to go
// after signing up, already checked by safeNextPath.
export function RegisterForm({ next }: { next: string }) {
  const router = useRouter();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormInput, unknown, RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { username: "", email: "", password: "", confirmPassword: "" },
  });

  async function onSubmit({ username, email, password }: RegisterFormValues) {
    const result = await signUp({ username, email, password });
    if (result.ok) {
      toast({ variant: "success", title: "Welcome to JUNO", description: "Your account is ready." });
      router.replace(next);
      router.refresh();
      return;
    }
    // Focus goes to the first field with an error, so keyboard and screen
    // reader users land on it.
    let focused = false;
    for (const field of fields) {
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
        label="Username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="maya"
        size="lg"
        hint="3 to 20 characters: a-z, 0-9 and _. Other users see it."
        error={errors.username?.message}
        {...register("username")}
      />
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
        autoComplete="new-password"
        size="lg"
        hint="At least 8 characters."
        error={errors.password?.message}
        {...register("password")}
      />
      <Input
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        size="lg"
        error={errors.confirmPassword?.message}
        {...register("confirmPassword")}
      />
      <Checkbox
        label={
          <>
            I agree to the <Link href="/terms">Terms of Service</Link> and the{" "}
            <Link href="/privacy">Privacy Policy</Link>.
          </>
        }
        error={errors.acceptTerms?.message}
        {...register("acceptTerms")}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="mt-1 w-full">
        {isSubmitting ? "Creating account…" : "Create account"}
      </Button>
      {/* Space for "Continue with Google / 42" (bonus #124). */}
    </form>
  );
}
