import { FORM_ERROR_KEY } from "@juno/shared";

// The friend buttons of the Friends page (#102), on the real routes of #176
// (docs/social/friends_api.md). Called from the browser: the session cookie
// says who I am, never a user id in the body.

export type FriendResult = { ok: true } | { ok: false; errors: Record<string, string> };
export type SendResult =
  { ok: true; status: "request_sent" | "friends" } | { ok: false; errors: Record<string, string> };

const OFFLINE = { [FORM_ERROR_KEY]: "Could not reach JUNO. Check your connection." };
const UNKNOWN = { [FORM_ERROR_KEY]: "Something went wrong" };

type Sent = { ok: true; status: number } | { ok: false; errors: Record<string, string> };

async function send(method: "POST" | "DELETE", url: string, body?: unknown): Promise<Sent> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.ok) return { ok: true, status: response.status };
    const data = (await response.json().catch(() => null)) as { errors?: Record<string, string> } | null;
    return { ok: false, errors: data?.errors ?? UNKNOWN };
  } catch {
    return { ok: false, errors: OFFLINE };
  }
}

// 201 request sent, or 200 when they had already asked me: we are friends now.
export async function sendFriendRequest(username: string): Promise<SendResult> {
  const result = await send("POST", "/api/friends/requests", { username });
  return result.ok ? { ok: true, status: result.status === 200 ? "friends" : "request_sent" } : result;
}

export function acceptFriendRequest(requestId: number) {
  return send("POST", `/api/friends/requests/${requestId}/accept`);
}

export function declineFriendRequest(requestId: number) {
  return send("POST", `/api/friends/requests/${requestId}/decline`);
}

// Cancels a request I sent.
export function cancelFriendRequest(requestId: number) {
  return send("DELETE", `/api/friends/requests/${requestId}`);
}

export function removeFriend(userId: string) {
  return send("DELETE", `/api/me/friends/${userId}`);
}

// The first message of an error, for a toast.
export function firstError(errors: Record<string, string>): string {
  return Object.values(errors)[0] ?? "Something went wrong";
}
