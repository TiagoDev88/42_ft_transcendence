import type { ReactNode } from "react";

import { PresenceAvatar, PresenceLabel } from "@/components/features/presence";
import { Avatar } from "@/components/ui/avatar";

type ProfileHeaderProps = {
  name: string;
  username: string;
  image: string | null;
  bio: string | null;
  // ISO date the account was created.
  createdAt: string;
  // "Edit profile" on my profile, the friend buttons on another user's (#101).
  actions?: ReactNode;
  // Another user's id: shows the online dot and "Online" when they are my friend (#99).
  presenceUserId?: string;
};

const memberSince = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

// Top of a profile page (#97): avatar (initials when there is none), name,
// @username, member since and bio. Same component for my profile and for
// other users', only the actions change.
export function ProfileHeader({ name, username, image, bio, createdAt, actions, presenceUserId }: ProfileHeaderProps) {
  const avatarClassName = "size-(--avatar-xl) text-xl md:size-(--avatar-2xl) md:text-3xl";
  return (
    <header className="-mx-4 flex flex-col items-center gap-4 bg-[radial-gradient(ellipse_at_top,var(--color-accent-muted),transparent_70%)] px-4 pt-4 pb-2 text-center md:mx-0 md:flex-row md:items-end md:gap-6 md:rounded-lg md:p-6 md:text-left">
      {presenceUserId ? (
        <PresenceAvatar
          userId={presenceUserId}
          announce={false}
          name={name}
          src={image}
          size="2xl"
          className={avatarClassName}
        />
      ) : (
        <Avatar name={name} src={image} size="2xl" className={avatarClassName} />
      )}
      <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 md:items-start">
        <h1 className="font-display text-3xl leading-tight font-semibold break-words">{name}</h1>
        <p className="text-sm text-text-muted">
          @{username} <span aria-hidden="true">·</span> Member since {memberSince.format(new Date(createdAt))}
          {presenceUserId && <PresenceLabel userId={presenceUserId} />}
        </p>
        {bio && <p className="max-w-prose leading-snug text-text">{bio}</p>}
      </div>
      {actions && <div className="flex w-full gap-2 md:w-auto">{actions}</div>}
    </header>
  );
}
