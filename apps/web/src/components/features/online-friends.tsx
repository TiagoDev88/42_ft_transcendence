"use client";

import type { FriendProfile } from "@juno/shared";
import Link from "next/link";

import { Avatar } from "@/components/ui/avatar";
import { useSocket } from "@/lib/realtime/socket-provider";

// "Online now" on /activity (#100): my friends that presence:update says are
// online, updated live. Before the socket answers nobody is shown as online,
// so the page never claims someone is there when we do not know.
export function OnlineFriends({ friends }: { friends: FriendProfile[] }) {
  const { presence } = useSocket();
  const online = friends.filter((f) => presence.get(f.id) === true);

  if (online.length === 0) {
    return <p className="text-sm text-text-muted">No friends online right now.</p>;
  }

  return (
    <ul aria-label="Friends online now" className="flex flex-col gap-1">
      {online.map((f) => (
        <li key={f.id}>
          <Link
            href={`/users/${f.username}`}
            className="-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 hover:bg-surface-raised"
          >
            <Avatar name={f.name} src={f.image} size="sm" status="online" />
            <span className="min-w-0 truncate text-sm">
              {f.name} <span className="text-text-subtle">@{f.username}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
