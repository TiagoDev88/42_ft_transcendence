import type { FriendProfile } from "@juno/shared";
import { MessageCircle, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import {
  AddFriendForm,
  CancelRequestButton,
  RemoveFriendButton,
  RequestButtons,
} from "@/components/features/friend-buttons";
import { PresenceAvatar } from "@/components/features/presence";
import { Badge } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { iconButtonVariants } from "@/components/ui/icon-button";
import { SectionHeader } from "@/components/ui/section-header";
import { listFriends } from "@/lib/api/friends";
import { requirePageUser } from "@/lib/api/require-user";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Friends · JUNO" };

const since = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" });

// Avatar, name and @username, linking to the profile.
function Person({ user, meta }: { user: FriendProfile; meta?: string }) {
  return (
    <Link href={`/users/${user.username}`} className="flex min-w-0 flex-1 items-center gap-3 text-text hover:text-text">
      <PresenceAvatar userId={user.id} name={user.name} src={user.image} size="md" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{user.name}</span>
        <span className="truncate text-xs text-text-subtle">
          @{user.username}
          {meta && ` · ${meta}`}
        </span>
      </span>
    </Link>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 font-sans text-base font-semibold">
        {title}
        <Badge variant={count > 0 ? "accent" : "neutral"}>{count}</Badge>
      </h2>
      {children}
    </section>
  );
}

// Friends (#102, screens.md): requests I received (Accept / Decline), requests
// I sent (Cancel), my friends (Message, Remove), and add a friend by username.
// Real data: the friends routes of #176. Online dots and live updates: the
// socket (#99).
export default async function FriendsPage() {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const { friends, receivedRequests, sentRequests } = await listFriends(me.id);
  const requests = receivedRequests.length + sentRequests.length;

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <SectionHeader
        as="h1"
        eyebrow="People"
        title="Friends"
        description={friends.length === 1 ? "1 friend" : `${friends.length} friends`}
      />

      <AddFriendForm />

      <Section title="Requests" count={requests}>
        {requests === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong p-4 text-sm text-text-muted">
            No pending requests. You&apos;re all caught up.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {receivedRequests.map((r) => (
              <li
                key={r.requestId}
                className={cn(cardVariants({ padding: "none" }), "flex flex-col gap-3 p-3 md:flex-row md:items-center")}
              >
                <Person user={r.user} meta={`wants to be friends · ${since.format(new Date(r.createdAt))}`} />
                <RequestButtons requestId={r.requestId} name={r.user.name} />
              </li>
            ))}
            {sentRequests.map((r) => (
              <li key={r.requestId} className="flex items-center gap-3 rounded-lg border border-border p-3">
                <Person user={r.user} meta={`request sent ${since.format(new Date(r.createdAt))} · pending`} />
                <CancelRequestButton requestId={r.requestId} name={r.user.name} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="My friends" count={friends.length}>
        {friends.length === 0 ? (
          <EmptyState
            icon={Users}
            headingLevel={3}
            title="No friends yet"
            text="Add someone by their username to see what they watch."
          />
        ) : (
          <ul className="flex flex-col gap-2 md:grid md:grid-cols-2">
            {friends.map((f) => (
              <li
                key={f.id}
                className={cn(cardVariants({ padding: "none" }), "flex items-center gap-1 py-2 pr-1 pl-3")}
              >
                <Person user={f} />
                <Link
                  href={`/chat/${f.id}`}
                  aria-label={`Message ${f.name}`}
                  className={iconButtonVariants({ className: "shrink-0" })}
                >
                  <MessageCircle aria-hidden="true" size={20} strokeWidth={1.5} />
                </Link>
                <RemoveFriendButton userId={f.id} name={f.name} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
