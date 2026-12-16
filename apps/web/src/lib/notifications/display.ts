import type { AccountAction, AppNotification } from "@juno/shared";

import { listStatusLabel } from "@/components/ui/status-badge";

// How a notification reads and where it leads (#142). Pure: used by the list,
// the toasts and the unit tests. Everything here is plain text: React escapes
// it, and no notification is ever rendered as HTML.

const ACCOUNT_TEXT: Record<AccountAction, string> = {
  password_changed: "Your password was changed. Your other sessions were logged out.",
  profile_updated: "Your profile was updated.",
  avatar_updated: "Your avatar was changed.",
  avatar_removed: "Your avatar was removed.",
  api_key_created: "A new API key was created.",
  api_key_revoked: "An API key was revoked.",
  intra42_linked: "Your 42 account was linked. You can now sign in with 42.",
};

/** The page a click on the notification opens. */
export function notificationHref(notification: AppNotification): string {
  const { actor } = notification;
  switch (notification.type) {
    case "welcome":
      return "/discover";
    case "friend_request":
      return "/friends";
    case "friend_accepted":
    case "friend_removed":
      return actor ? `/users/${encodeURIComponent(actor.username)}` : "/friends";
    case "message":
      return actor ? `/chat/${actor.id}` : "/chat";
    case "friend_activity":
      return `/movies/${notification.data.movie.tmdbId}`;
    case "account":
      return notification.data.action.startsWith("api_key") ? "/settings/api-keys" : "/settings/profile";
  }
}

/**
 * The notification as one sentence, for toasts and screen readers. The list
 * shows the same words, with links on the names.
 */
export function notificationText(notification: AppNotification): string {
  const who = notification.actor?.name ?? "Someone";
  switch (notification.type) {
    case "welcome":
      return "Welcome to JUNO! Find a movie and add it to one of your lists.";
    case "friend_request":
      return `${who} sent you a friend request.`;
    case "friend_accepted":
      return `${who} accepted your friend request.`;
    case "friend_removed":
      return `${who} removed you from their friends.`;
    case "message": {
      const { count } = notification.data;
      return count === 1 ? `${who} sent you a message.` : `${who} sent you ${count} messages.`;
    }
    case "friend_activity": {
      const { data } = notification;
      const title = data.movie.title;
      if (data.kind === "list") return `${who} added ${title} to ${listStatusLabel[data.status]}.`;
      if (data.kind === "watched") return `${who} watched ${title}.`;
      return `${who} rated ${title} ${data.rating} out of 5.`;
    }
    case "account": {
      const { action, name } = notification.data;
      return action === "api_key_created" && name ? `A new API key was created: ${name}.` : ACCOUNT_TEXT[action];
    }
  }
}

/** Adds or replaces notifications by id, newest first (live events and pages can bring the same one). */
export function mergeNotifications(current: AppNotification[], incoming: AppNotification[]): AppNotification[] {
  const byId = new Map(current.map((n) => [n.id, n]));
  for (const n of incoming) byId.set(n.id, n);
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}
