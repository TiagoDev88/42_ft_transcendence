"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FORM_ERROR_KEY } from "@juno/shared";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useForm, type FieldValues, type Path, type UseFormSetError } from "react-hook-form";

import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalClose } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { changePassword, deleteAccount, removeAvatar, updateProfile, uploadAvatar } from "@/lib/api/settings";
import {
  avatarError,
  AVATAR_TYPES,
  BIO_MAX,
  passwordFormSchema,
  profileFormSchema,
  type PasswordFormInput,
  type ProfileFormInput,
} from "@/lib/profile-schemas";

type Toast = ReturnType<typeof useToast>;

// Puts each server error under its field; "_" (or a field the form does not
// have) goes to a toast.
function showErrors<T extends FieldValues>(
  errors: Record<string, string>,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
  toast: Toast,
) {
  let focused = false;
  for (const field of fields) {
    const message = errors[field];
    if (!message) continue;
    setError(field, { message }, { shouldFocus: !focused });
    focused = true;
  }
  if (errors[FORM_ERROR_KEY]) toast({ variant: "error", title: errors[FORM_ERROR_KEY] });
  else if (!focused) toast({ variant: "error", title: "Something went wrong", description: "Try again." });
}

// Avatar: preview the chosen file, upload it, or go back to the initials.
function AvatarField({ name, image }: { name: string; image: string | null }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState(image);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A preview is a blob: URL in memory; free it when it is replaced.
  useEffect(() => {
    return () => {
      if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
    };
  }, [src]);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const problem = avatarError(file);
    setError(problem);
    if (problem) return;
    setBusy(true);
    const result = await uploadAvatar(file);
    setBusy(false);
    if (!result.ok) {
      setError(result.errors.avatar ?? "Could not upload the image");
      return;
    }
    setSrc(URL.createObjectURL(file));
    toast({ variant: "success", title: "Avatar updated" });
  }

  async function onRemove() {
    setBusy(true);
    const result = await removeAvatar();
    setBusy(false);
    if (!result.ok) return toast({ variant: "error", title: "Could not remove the avatar" });
    setSrc(null);
    setError(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        {src?.startsWith("blob:") ? (
          // unoptimized: a local preview, not a file on our server.
          <Image
            src={src}
            alt=""
            width={80}
            height={80}
            unoptimized
            className="size-(--avatar-xl) shrink-0 rounded-full object-cover"
          />
        ) : (
          <Avatar name={name} src={src} size="xl" />
        )}
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept={AVATAR_TYPES.join(",")}
            onChange={onFile}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />
          <Button onClick={() => input.current?.click()} loading={busy}>
            Upload avatar
          </Button>
          {src && (
            <Button variant="ghost" onClick={onRemove} disabled={busy}>
              Use default
            </Button>
          )}
        </div>
      </div>
      <p className={error ? "text-xs text-danger" : "text-xs text-text-subtle"} role={error ? "alert" : undefined}>
        {error ?? "JPG, PNG or WebP, up to 2 MB. Without a photo, your initials are shown."}
      </p>
    </div>
  );
}

type ProfileFormProps = { name: string; username: string; bio: string | null; image: string | null };

// Display name, username and bio (#98).
export function ProfileForm({ name, username, bio, image }: ProfileFormProps) {
  const router = useRouter();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm<ProfileFormInput>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name, username, bio: bio ?? "" },
  });

  async function onSubmit(values: ProfileFormInput) {
    const result = await updateProfile(values);
    if (!result.ok) return showErrors(result.errors, ["name", "username", "bio"], setError, toast);
    reset(values);
    toast({ variant: "success", title: "Profile saved" });
    // TODO(#41): with the real route, a new username changes the profile URL:
    // router.push(`/users/${values.username}`) when it changed.
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <AvatarField name={name} image={image} />
      <Input label="Display name" autoComplete="name" {...register("name")} error={errors.name?.message} />
      <Input
        label="Username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        hint="Your profile address: /users/your_username"
        {...register("username")}
        error={errors.username?.message}
      />
      <Textarea
        label="Bio"
        rows={3}
        maxLength={BIO_MAX}
        defaultValue={bio ?? ""}
        {...register("bio")}
        error={errors.bio?.message}
      />
      <div className="grid grid-cols-2 gap-2 md:flex md:justify-end">
        <Link href={`/users/${username}`} className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
        <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

// Change password (#98, Terms of Service). My other sessions are logged out.
export function PasswordForm() {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordFormInput>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  async function onSubmit(values: PasswordFormInput) {
    const result = await changePassword(values.currentPassword, values.newPassword);
    if (!result.ok) return showErrors(result.errors, ["currentPassword", "newPassword"], setError, toast);
    reset();
    toast({ variant: "success", title: "Password changed", description: "Your other sessions were logged out." });
  }

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <Input
        label="Current password"
        type="password"
        autoComplete="current-password"
        {...register("currentPassword")}
        error={errors.currentPassword?.message}
      />
      <Input
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters"
        {...register("newPassword")}
        error={errors.newPassword?.message}
      />
      <Input
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        {...register("confirmPassword")}
        error={errors.confirmPassword?.message}
      />
      <div className="flex md:justify-end">
        <Button type="submit" loading={isSubmitting} className="w-full md:w-auto">
          Change password
        </Button>
      </div>
    </form>
  );
}

// Danger zone: delete the account after a confirmation (Privacy Policy).
export function DeleteAccountButton() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onDelete() {
    setBusy(true);
    const result = await deleteAccount();
    setBusy(false);
    if (!result.ok) {
      toast({ variant: "error", title: result.errors[FORM_ERROR_KEY] ?? "Something went wrong" });
      return;
    }
    // The route clears the session cookie (204).
    setOpen(false);
    router.replace("/login");
    router.refresh();
  }

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title="Delete your account?"
      description="Your profile, lists, ratings, friends and messages are deleted at once. This cannot be undone."
      trigger={
        <Button variant="danger" className="w-full md:w-auto">
          Delete account
        </Button>
      }
      actions={
        <>
          <ModalClose asChild>
            <Button variant="outline">Cancel</Button>
          </ModalClose>
          <Button variant="danger" loading={busy} onClick={onDelete}>
            Delete my account
          </Button>
        </>
      }
    />
  );
}
