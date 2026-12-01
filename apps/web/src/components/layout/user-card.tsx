import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";

import { Avatar } from "@/components/ui/avatar";
import { iconButtonVariants } from "@/components/ui/icon-button";
import type { SessionUser } from "@/lib/api/session";

// Bottom of the sidebar: who is logged in, a link to their profile and to the settings.
export function UserCard({ user, onNavigate }: { user: SessionUser; onNavigate?: () => void }) {
  return (
    <div className="flex items-center gap-2.5 border-t border-border px-2 pt-3">
      <Avatar name={user.name} src={user.image} size="sm" status="online" ringClassName="ring-surface-alt" />
      <Link
        href={`/users/${user.username}`}
        onClick={onNavigate}
        className="flex min-w-0 flex-col text-text hover:text-text"
      >
        <span className="truncate text-base font-medium">{user.name}</span>
        <span className="truncate text-xs text-text-subtle">@{user.username} · Online</span>
      </Link>
      <Link
        href="/settings/profile"
        onClick={onNavigate}
        aria-label="Edit profile and settings"
        className={iconButtonVariants({ size: "sm", className: "ml-auto" })}
      >
        <SlidersHorizontal aria-hidden="true" size={20} strokeWidth={1.5} />
      </Link>
    </div>
  );
}
