import type { NotificationsPage } from "@juno/shared";

// The notification routes (#151), called from the browser. The session
// cookie says who I am: no user id is ever sent.
// Contract: docs/realtime/events.md, "Notifications".

export type NotificationResult = { ok: true } | { ok: false; error: string };

const OFFLINE = "Could not reach JUNO. Check your connection.";

async function send(method: "PATCH" | "POST" | "DELETE", url: string, body?: unknown): Promise<NotificationResult> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.ok) return { ok: true };
    const data = (await response.json().catch(() => null)) as { errors?: Record<string, string> } | null;
    return { ok: false, error: Object.values(data?.errors ?? {})[0] ?? "Something went wrong" };
  } catch {
    return { ok: false, error: OFFLINE };
  }
}

export function setNotificationRead(id: number, read: boolean) {
  return send("PATCH", `/api/notifications/${id}`, { read });
}

export function markAllNotificationsRead() {
  return send("POST", "/api/notifications/read-all");
}

export function deleteNotification(id: number) {
  return send("DELETE", `/api/notifications/${id}`);
}

/** The next page, after the notification with id `cursor`. Null when it failed. */
export async function fetchNotifications(cursor?: number): Promise<NotificationsPage | null> {
  const query = cursor === undefined ? "" : `?cursor=${cursor}`;
  try {
    const response = await fetch(`/api/notifications${query}`, { cache: "no-store" });
    return response.ok ? ((await response.json()) as NotificationsPage) : null;
  } catch {
    return null;
  }
}
