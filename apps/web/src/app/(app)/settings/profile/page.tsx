import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { DeleteAccountButton, PasswordForm, ProfileForm } from "@/components/features/settings-forms";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card } from "@/components/ui/card";
import { iconButtonVariants } from "@/components/ui/icon-button";
import { getProfile } from "@/lib/api/profile";
import { requirePageUser } from "@/lib/api/require-user";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Edit profile · JUNO" };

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
// change password; delete the account. The values come from the database and
// the forms save through the /api/me routes (#202, src/lib/api/settings.ts).
export default async function EditProfilePage() {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const profile = await getProfile(me.username, me.id);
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

      <SettingsBlock title="Password" text="Changing it logs you out on your other devices.">
        <PasswordForm />
      </SettingsBlock>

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
