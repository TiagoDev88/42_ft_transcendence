"use client";

import type { AppNotification, NotificationsPage } from "@juno/shared";
import { Bell, BellOff, Check, CheckCheck, Circle, KeyRound, Sparkles, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { RelativeTime } from "@/components/features/activity-feed";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";
import {
  deleteNotification,
  fetchNotifications,
  markAllNotificationsRead,
  setNotificationRead,
} from "@/lib/api/notification-actions";
import { mergeNotifications, notificationHref, notificationText } from "@/lib/notifications/display";
import { useSocketEvent } from "@/lib/realtime/socket-provider";
import { cn } from "@/lib/utils";

// Icon of the notifications that have no actor (no avatar to show).
const ownIcon: Partial<Record<AppNotification["type"], LucideIcon>> = { welcome: Sparkles, account: KeyRound };

// The /notifications list (#142, #151): create, update (read / unread, all
// read) and delete, live. Every change is sent to the route first, and the
// screen changes when the route answers; the socket events then bring the
// same change to my other tabs (applying one twice changes nothing).
export function NotificationList({ initial }: { initial: NotificationsPage }) {
  const toast = useToast();
  const [items, setItems] = useState(initial.notifications);
  const [unread, setUnread] = useState(initial.unreadCount);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  useSocketEvent("notification:new", ({ notification, unreadCount }) => {
    setItems((current) => mergeNotifications(current, [notification]));
    setUnread(unreadCount);
  });
  useSocketEvent("notification:updated", ({ ids, read, unreadCount }) => {
    applyRead(ids, read);
    setUnread(unreadCount);
  });
  useSocketEvent("notification:deleted", ({ ids, unreadCount }) => {
    setItems((current) => current.filter((n) => !ids.includes(n.id)));
    setUnread(unreadCount);
  });

  function applyRead(ids: number[] | "all", read: boolean) {
    const readAt = read ? new Date().toISOString() : null;
    setItems((current) =>
      current.map((n) =>
        (ids === "all" || ids.includes(n.id)) && (n.readAt !== null) !== read ? { ...n, readAt } : n,
      ),
    );
  }

  async function toggleRead(notification: AppNotification) {
    const read = notification.readAt === null;
    const result = await setNotificationRead(notification.id, read);
    if (!result.ok) return toast({ variant: "error", title: result.error });
    applyRead([notification.id], read);
    setUnread((count) => Math.max(0, count + (read ? -1 : 1)));
  }

  async function remove(notification: AppNotification) {
    const result = await deleteNotification(notification.id);
    if (!result.ok) return toast({ variant: "error", title: result.error });
    setItems((current) => current.filter((n) => n.id !== notification.id));
    if (notification.readAt === null) setUnread((count) => Math.max(0, count - 1));
  }

  async function readAll() {
    setMarkingAll(true);
    const result = await markAllNotificationsRead();
    setMarkingAll(false);
    if (!result.ok) return toast({ variant: "error", title: result.error });
    applyRead("all", true);
    setUnread(0);
  }

  async function loadMore() {
    if (cursor === null) return;
    setLoadingMore(true);
    const page = await fetchNotifications(cursor);
    setLoadingMore(false);
    if (!page) return toast({ variant: "error", title: "Could not load more notifications" });
    setItems((current) => mergeNotifications(current, page.notifications));
    setCursor(page.nextCursor);
    setUnread(page.unreadCount);
  }

  // Opening a notification reads it. Not awaited: the link opens at once.
  function open(notification: AppNotification) {
    if (notification.readAt === null) void setNotificationRead(notification.id, true);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-text-muted" aria-live="polite">
          {unread === 0 ? "You are all caught up." : `${unread} unread`}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={readAll}
          loading={markingAll}
          disabled={unread === 0}
        >
          <CheckCheck aria-hidden="true" size={16} strokeWidth={1.5} />
          Mark all as read
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title="No notifications"
          text="Friend requests, messages and what your friends watch will show up here."
        />
      ) : (
        <ul aria-label="Your notifications" className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {items.map((notification) => (
            <li key={notification.id}>
              <NotificationItem
                notification={notification}
                onOpen={() => open(notification)}
                onToggleRead={() => toggleRead(notification)}
                onDelete={() => remove(notification)}
              />
            </li>
          ))}
        </ul>
      )}

      {cursor !== null && (
        <Button variant="ghost" className="self-center" onClick={loadMore} loading={loadingMore}>
          Load more
        </Button>
      )}
    </div>
  );
}

type NotificationItemProps = {
  notification: AppNotification;
  onOpen: () => void;
  onToggleRead: () => void;
  onDelete: () => void;
};

function NotificationItem({ notification, onOpen, onToggleRead, onDelete }: NotificationItemProps) {
  const unread = notification.readAt === null;
  const text = notificationText(notification);
  const { actor } = notification;
  const Icon = ownIcon[notification.type] ?? Bell;

  return (
    // Unread: an accent bar on the left, bolder text and a dot. Never colour alone: the
    // screen reader hears "Unread" and the button says "Mark as read".
    <article className={cn("flex items-start gap-3 border-l-2 px-4 py-3", unread ? "border-accent" : "border-transparent")}>
      {actor ? (
        <Avatar name={actor.name} src={actor.image} size="sm" />
      ) : (
        <span className="flex size-(--avatar-sm) shrink-0 items-center justify-center rounded-full bg-surface-raised text-text-muted">
          <Icon aria-hidden="true" size={16} strokeWidth={1.5} />
        </span>
      )}

      <Link href={notificationHref(notification)} onClick={onOpen} className="flex min-w-0 flex-1 flex-col gap-0.5 text-text hover:text-text">
        <span className={cn("text-sm", unread ? "font-medium text-text" : "text-text-muted")}>
          {unread && <span className="sr-only">Unread: </span>}
          {text}
        </span>
        <RelativeTime iso={notification.createdAt} />
      </Link>

      <div className="flex shrink-0 items-center gap-1">
        {unread && <Circle aria-hidden="true" size={8} className="mr-1 fill-accent text-accent" />}
        <IconButton aria-label={unread ? `Mark as read: ${text}` : `Mark as unread: ${text}`} size="sm" onClick={onToggleRead}>
          {unread ? (
            <Check aria-hidden="true" size={16} strokeWidth={1.5} />
          ) : (
            <Circle aria-hidden="true" size={14} strokeWidth={1.5} />
          )}
        </IconButton>
        <IconButton aria-label={`Delete: ${text}`} size="sm" onClick={onDelete}>
          <Trash2 aria-hidden="true" size={16} strokeWidth={1.5} />
        </IconButton>
      </div>
    </article>
  );
}
