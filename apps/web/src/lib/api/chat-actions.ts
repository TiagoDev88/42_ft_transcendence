import { FORM_ERROR_KEY, type ChatHistoryPage, type ChatMessage } from "@juno/shared";

// The chat buttons (#103), on the real routes of #183 (docs/api/chat_routes.md).
// Called from the browser: the session cookie says who I am.

type Errors = Record<string, string>;
const OFFLINE = { [FORM_ERROR_KEY]: "Could not reach JUNO. Check your connection." };
const UNKNOWN = { [FORM_ERROR_KEY]: "Something went wrong" };

async function call<T>(
  url: string,
  init?: RequestInit,
): Promise<{ ok: true; data: T } | { ok: false; errors: Errors }> {
  try {
    const response = await fetch(url, init);
    const data = (await response.json().catch(() => null)) as (T & { errors?: Errors }) | null;
    if (response.ok) return { ok: true, data: data as T };
    return { ok: false, errors: data?.errors ?? UNKNOWN };
  } catch {
    return { ok: false, errors: OFFLINE };
  }
}

// 201 with the saved message. 403 when we are no longer friends.
export function sendChatMessage(receiverId: string, content: string) {
  return call<ChatMessage>("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ receiverId, content }),
  });
}

// Older messages than `cursor`, oldest first within the page.
export function loadOlderMessages(friendId: string, cursor: number) {
  const query = new URLSearchParams({ friendId, cursor: String(cursor), limit: "30" });
  return call<ChatHistoryPage>(`/api/messages?${query}`);
}

// Messages from `since` on (createdAt, inclusive), oldest first: the catch-up
// after a reconnection (#99). `cursor` continues a page that had more.
export function loadNewMessages(friendId: string, since: string, cursor?: number) {
  const query = new URLSearchParams({ friendId, since, limit: "50" });
  if (cursor !== undefined) query.set("cursor", String(cursor));
  return call<ChatHistoryPage>(`/api/messages?${query}`);
}

// Marks the friend's messages to me as read (204). Idempotent.
export function markConversationRead(friendId: string) {
  return call<null>(`/api/messages/conversations/${friendId}/read`, { method: "POST" });
}
