"use client";

import { MESSAGE_MAX, sendMessageSchema, type ChatMessage, type FriendProfile } from "@juno/shared";
import { ChevronLeft, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { PresenceAvatar } from "@/components/features/presence";
import { Button } from "@/components/ui/button";
import { iconButtonVariants } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";
import { loadNewMessages, loadOlderMessages, markConversationRead, sendChatMessage } from "@/lib/api/chat-actions";
import { useSocketEvent } from "@/lib/realtime/socket-provider";
import { cn } from "@/lib/utils";

type ConversationProps = {
  meId: string;
  friend: FriendProfile;
  initial: ChatMessage[];
  initialCursor: number | null;
  // false when we are not friends: the history stays, new messages are refused.
  canMessage: boolean;
};

// In the browser's time zone. The server does not know it, so the times are
// written only after hydration (see useHydrated): every message, the first
// ones and the ones from "Load older messages", shows the same zone.
const time = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" });

const noSubscribe = () => () => {};

// false on the server and during hydration, true right after.
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

// The same message can come from the HTTP response, the chat:message event and
// the catch-up: keep one of each id, in the order they were saved.
function merge(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

// One conversation (#103), live with the socket (#99). Messages are text,
// never HTML (React escapes them).
export function Conversation({ meId, friend, initial, initialCursor, canMessage }: ConversationProps) {
  const router = useRouter();
  const toast = useToast();
  const [messages, setMessages] = useState(initial);
  // A page reused from the client cache gets fresh history on refresh: add it.
  const [seenInitial, setSeenInitial] = useState(initial);
  if (initial !== seenInitial) {
    setSeenInitial(initial);
    setMessages((current) => merge(current, initial));
  }
  const [cursor, setCursor] = useState(initialCursor);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const hydrated = useHydrated();
  // Not friends and nothing to show: we never talked, so "no longer friends" would be wrong.
  const neverTalked = !canMessage && initial.length === 0;

  // Opening the conversation reads it; refresh so the unread badges update.
  useEffect(() => {
    void markConversationRead(friend.id).then((r) => r.ok && router.refresh());
  }, [friend.id, router]);

  // Adds messages of this conversation; the friend's ones are read right away.
  function receive(incoming: ChatMessage[]) {
    const ours = incoming.filter(
      (m) =>
        (m.senderId === friend.id && m.receiverId === meId) || (m.senderId === meId && m.receiverId === friend.id),
    );
    if (ours.length === 0) return;
    setMessages((current) => merge(current, ours));
    if (ours.some((m) => m.senderId === friend.id)) {
      void markConversationRead(friend.id).then((r) => r.ok && router.refresh());
    }
  }

  // Live: the friend's messages, and mine sent from another tab.
  useSocketEvent("chat:message", (message) => receive([message]));

  // After a reconnection, what was sent while we were away (catch-up). `since`
  // includes the last message we have, so merge() drops the repeat.
  useSocketEvent("connect", async () => {
    const since = messages.at(-1)?.createdAt ?? new Date(0).toISOString();
    let page = await loadNewMessages(friend.id, since);
    while (page.ok) {
      receive(page.data.messages);
      if (!page.data.hasMore || page.data.nextCursor === null) break;
      page = await loadNewMessages(friend.id, since, page.data.nextCursor);
    }
  });

  // New messages at the bottom stay in view; older ones loaded on top do not jump.
  useLayoutEffect(() => {
    const el = log.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
    stickToBottom.current = true;
  }, [messages]);

  async function olderMessages() {
    if (cursor === null) return;
    setLoadingOlder(true);
    const result = await loadOlderMessages(friend.id, cursor);
    setLoadingOlder(false);
    if (!result.ok) return toast({ variant: "error", title: "Could not load older messages" });
    stickToBottom.current = false;
    const el = log.current;
    const fromBottom = el ? el.scrollHeight - el.scrollTop : 0;
    setMessages((m) => merge(m, result.data.messages));
    setCursor(result.data.hasMore ? result.data.nextCursor : null);
    requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight - fromBottom;
    });
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    // The same rule as the route (#60): trimmed, not empty, at most MESSAGE_MAX.
    const parsed = sendMessageSchema.shape.content.safeParse(draft);
    if (!parsed.success || sending) return;
    const content = parsed.data;
    setSending(true);
    const result = await sendChatMessage(friend.id, content);
    setSending(false);
    if (!result.ok) {
      toast({ variant: "error", title: Object.values(result.errors)[0] ?? "Message not sent" });
      return;
    }
    setDraft("");
    setMessages((m) => merge(m, [result.data]));
    // The list on the left shows the new last message.
    router.refresh();
  }

  // Enter sends, Shift+Enter starts a new line.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  const left = MESSAGE_MAX - draft.length;

  return (
    // Phones: the conversation fills the screen under the mobile header (h-15),
    // so the page never scrolls behind it. From md up: a card beside the list.
    <section
      aria-label={`Conversation with ${friend.name}`}
      className="fixed inset-x-0 top-15 bottom-0 z-10 flex flex-col overflow-hidden bg-surface md:static md:h-[calc(100dvh-8rem)] md:min-h-96 md:rounded-lg md:border md:border-border"
    >
      <header className="flex items-center gap-2 border-b border-border px-2 py-2 md:px-4">
        <Link
          href="/chat"
          aria-label="Back to conversations"
          className={iconButtonVariants({ className: "md:hidden" })}
        >
          <ChevronLeft aria-hidden="true" size={20} strokeWidth={2} />
        </Link>
        <Link
          href={`/users/${friend.username}`}
          className="flex min-w-0 items-center gap-2.5 text-text hover:text-text"
        >
          <PresenceAvatar userId={friend.id} name={friend.name} src={friend.image} size="sm" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{friend.name}</span>
            <span className="truncate text-xs text-text-subtle">@{friend.username}</span>
          </span>
        </Link>
      </header>

      <div
        ref={log}
        role="log"
        aria-live="polite"
        className="flex flex-1 flex-col gap-2 overflow-y-auto px-3 py-4 md:px-5"
      >
        {cursor !== null && (
          <Button variant="ghost" size="sm" className="self-center" loading={loadingOlder} onClick={olderMessages}>
            Load older messages
          </Button>
        )}
        {messages.length === 0 && canMessage && (
          <p className="m-auto max-w-xs text-center text-sm text-text-muted">
            No messages yet. Say hello to {friend.name}!
          </p>
        )}
        {messages.map((m) => {
          const mine = m.senderId === meId;
          return (
            <div
              key={m.id}
              className={cn(
                "flex max-w-[80%] flex-col gap-0.5",
                mine ? "items-end self-end" : "items-start self-start",
              )}
            >
              <p
                className={cn(
                  "rounded-2xl px-3.5 py-2 leading-snug break-words whitespace-pre-wrap",
                  mine ? "bg-accent text-accent-fg" : "bg-surface-raised text-text",
                )}
              >
                <span className="sr-only">{mine ? "You: " : `${friend.name}: `}</span>
                {m.content}
              </p>
              <time dateTime={m.createdAt} className="min-h-4 px-1 text-2xs text-text-subtle">
                {hydrated && time.format(new Date(m.createdAt))}
              </time>
            </div>
          );
        })}
      </div>

      {canMessage ? (
        <form
          onSubmit={send}
          className="flex items-end gap-2 border-t border-border p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:p-3"
        >
          <label htmlFor="message" className="sr-only">
            Write a message
          </label>
          <textarea
            id="message"
            rows={1}
            value={draft}
            maxLength={MESSAGE_MAX}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Write a message…"
            aria-describedby="message-left"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-md border border-border-strong bg-bg px-3 py-2.5 text-base text-text placeholder:text-text-subtle focus:border-accent focus:outline-none md:text-sm"
          />
          <span
            id="message-left"
            className={cn("sr-only", left < 50 && "not-sr-only self-center text-xs text-text-subtle")}
          >
            {left} characters left
          </span>
          <Button
            type="submit"
            aria-label="Send message"
            loading={sending}
            disabled={!draft.trim()}
            className="size-11 shrink-0 p-0"
          >
            <SendHorizontal aria-hidden="true" size={18} strokeWidth={2} />
          </Button>
        </form>
      ) : (
        <p className="border-t border-border p-3 text-center text-sm text-text-muted">
          {neverTalked ? (
            <>
              You can only message friends.{" "}
              <Link href={`/users/${friend.username}`}>See {friend.name}&apos;s profile</Link>
            </>
          ) : (
            "You are no longer friends, so you can't send new messages."
          )}
        </p>
      )}
    </section>
  );
}
