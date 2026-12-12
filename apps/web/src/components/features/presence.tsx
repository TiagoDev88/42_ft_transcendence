"use client";

import { Avatar } from "@/components/ui/avatar";
import { usePresence } from "@/lib/realtime/socket-provider";

type PresenceAvatarProps = Omit<Parameters<typeof Avatar>[0], "status"> & {
  userId: string;
  // false where PresenceLabel already says it in words.
  announce?: boolean;
};

const label = { online: "Online", offline: "Offline" } as const;

// A friend's avatar with the online dot (#99), green or grey as presence:update
// says. No dot while unknown: not a friend, or the socket has not answered yet
// (so the server HTML and the first render match). The dot is only colour, so
// screen readers get the word.
export function PresenceAvatar({ userId, announce = true, ...avatar }: PresenceAvatarProps) {
  const status = usePresence(userId);
  return (
    <>
      <Avatar {...avatar} status={status} />
      {status && announce && <span className="sr-only">{label[status]}</span>}
    </>
  );
}

// "Online" / "Offline" in words, for places with room for it (the profile).
export function PresenceLabel({ userId }: { userId: string }) {
  const status = usePresence(userId);
  if (!status) return null;
  return (
    <>
      {" "}
      <span aria-hidden="true">·</span> {label[status]}
    </>
  );
}
