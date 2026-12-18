import { Check, ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { DeleteAccountButton, Link42Form, PasswordForm, ProfileForm } from "@/components/features/settings-forms";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card } from "@/components/ui/card";
import { iconButtonVariants } from "@/components/ui/icon-button";
import { getLoginMethods } from "@/lib/api/login-methods";
import { getProfile } from "@/lib/api/profile";
import { requirePageUser } from "@/lib/api/require-user";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Edit profile · JUNO" };

// Codes Better Auth puts in /settings/profile?error= when linking 42 fails
// (#259). Never shown raw: anything else gets the general message. A Map, not
// an object: ?error=constructor must not find a built-in member.
const link42Errors = new Map<string, string>([
  ["account_already_linked_to_different_user", "This 42 account is already linked to another JUNO user."],
]);
const link42ErrorFallback = "Could not link 42, try again.";

function SettingsBlock({
  title,
  text,
  danger,
  children,
}: {
  title: string;
  text: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Card as="section" padding="lg" className={cn("flex flex-col gap-4", danger && "border-danger-muted")}>
      <div className="flex flex-col gap-1">
        <h2 className={cn("font-sans text-lg font-semibold", danger && "text-danger")}>{title}</h2>
        <p className="text-sm text-text-muted">{text}</p>
      </div>
      {children}
    </Card>
  );
}

// Edit profile (#98, screens.md): avatar, display name, username and bio;
// change password; link 42; delete the account. The values come from the
// database and the forms save through the /api/me routes (#202, #259,
// src/lib/api/settings.ts).
export default async function EditProfilePage({ searchParams }: PageProps<"/settings/profile">) {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const [profile, methods, { error: rawError }] = await Promise.all([
    getProfile(me.username, me.id),
    getLoginMethods(me.id),
    searchParams,
  ]);
  const link42Error =
    typeof rawError === "string" && rawError ? (link42Errors.get(rawError) ?? link42ErrorFallback) : null;
  const user = profile ?? { name: me.name, username: me.username, bio: null, image: me.image };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="-ml-2.5 flex items-center gap-1">
        <Link href={`/users/${user.username}`} aria-label="Back to my profile" className={iconButtonVariants()}>
          <ChevronLeft aria-hidden="true" size={20} strokeWidth={2} />
        </Link>
        <h1 className="font-display text-3xl leading-tight font-semibold">Edit profile</h1>
      </div>
      <SettingsTabs active="/settings/profile" />

      <SettingsBlock title="Profile" text="This is what your friends see on your profile page.">
        <ProfileForm name={user.name} username={user.username} bio={user.bio} image={user.image} />
      </SettingsBlock>

      {/* A user who only signs in with 42 has no password to change (#259). */}
      {methods.password && (
        <SettingsBlock title="Password" text="Changing it logs you out on your other devices.">
          <PasswordForm />
        </SettingsBlock>
      )}

      {/* 42 account (#259, bonus #124): linked, or a form to link it. Hidden
          when the server has no 42 app set up and nothing is linked. */}
      {(methods.intra42 || (methods.password && methods.intra42Available)) && (
        <SettingsBlock
          title="42 account"
          text={
            methods.intra42
              ? "You can log in with your 42 account."
              : "Link your 42 account to log in with it too. Your password keeps working."
          }
        >
          {link42Error && !methods.intra42 && (
            <p
              role="alert"
              className="rounded-md border border-danger-muted bg-danger-muted px-3 py-2.5 text-sm text-text"
            >
              {link42Error}
            </p>
          )}
          {methods.intra42 ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-success">
              <Check aria-hidden="true" size={16} strokeWidth={2.5} />
              42 account linked
            </p>
          ) : (
            <Link42Form />
          )}
        </SettingsBlock>
      )}

      <SettingsBlock
        danger
        title="Delete account"
        text="Deletes your profile, lists, ratings, friends and messages for good."
      >
        <div className="flex md:justify-end">
          <DeleteAccountButton />
        </div>
      </SettingsBlock>
    </div>
  );
}
