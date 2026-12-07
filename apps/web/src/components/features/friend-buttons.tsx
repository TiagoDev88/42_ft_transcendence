"use client";

import { usernameSchema } from "@juno/shared";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalClose } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  firstError,
  removeFriend,
  sendFriendRequest,
  type FriendResult,
} from "@/lib/api/friend-actions";

// Runs a friend action, then reloads the page data from the server, so every
// section shows the new state. Errors go to a toast.
function useFriendAction() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<FriendResult>, success?: string): Promise<boolean> {
    setBusy(true);
    const result = await action();
    setBusy(false);
    if (!result.ok) {
      toast({ variant: "error", title: firstError(result.errors) });
      return false;
    }
    if (success) toast({ variant: "success", title: success });
    router.refresh();
    return true;
  }

  return { busy, run };
}

// Add a friend by their exact username (there is no user search route).
// Errors ("User not found", "Already friends") show under the field.
export function AddFriendForm() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | undefined>();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const value = username.trim().toLowerCase().replace(/^@/, "");
    const parsed = usernameSchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setBusy(true);
    const result = await sendFriendRequest(value);
    setBusy(false);
    if (!result.ok) {
      setError(result.errors.username ?? firstError(result.errors));
      return;
    }
    setError(undefined);
    setUsername("");
    // They had already asked me: the route accepted their request instead.
    const title = result.status === "friends" ? `You and @${value} are friends` : `Request sent to @${value}`;
    toast({ variant: "success", title });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex items-start gap-2">
      <Input
        label="Add a friend by username"
        hideLabel
        placeholder="Add a friend by username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        error={error}
        className="flex-1"
      />
      <Button type="submit" loading={busy} className="shrink-0 gap-2">
        <UserPlus aria-hidden="true" size={16} strokeWidth={1.5} />
        Add
      </Button>
    </form>
  );
}

// Accept · Decline on a request I received.
export function RequestButtons({ requestId, name }: { requestId: number; name: string }) {
  const { busy, run } = useFriendAction();
  return (
    <div className="grid grid-cols-2 gap-2 md:flex">
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => run(() => declineFriendRequest(requestId))}
        aria-label={`Decline ${name}'s request`}
      >
        Decline
      </Button>
      <Button
        disabled={busy}
        onClick={() => run(() => acceptFriendRequest(requestId), `You and ${name} are friends`)}
        aria-label={`Accept ${name}'s request`}
      >
        Accept
      </Button>
    </div>
  );
}

// Cancel on a request I sent.
export function CancelRequestButton({ requestId, name }: { requestId: number; name: string }) {
  const { busy, run } = useFriendAction();
  return (
    <Button
      variant="ghost"
      disabled={busy}
      onClick={() => run(() => cancelFriendRequest(requestId))}
      aria-label={`Cancel the request to ${name}`}
    >
      Cancel
    </Button>
  );
}

// Remove, after a confirmation (screens.md: "Remove with confirm Modal").
export function RemoveFriendButton({ userId, name }: { userId: string; name: string }) {
  const { busy, run } = useFriendAction();
  const [open, setOpen] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title={`Remove ${name}?`}
      description="You stop seeing each other's activity and online status. You can add them again later."
      trigger={
        <Button variant="ghost" aria-label={`Remove ${name} from friends`}>
          Remove
        </Button>
      }
      actions={
        <>
          <ModalClose asChild>
            <Button variant="outline">Cancel</Button>
          </ModalClose>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              if (await run(() => removeFriend(userId), `${name} removed from friends`)) setOpen(false);
            }}
          >
            Remove
          </Button>
        </>
      }
    />
  );
}
