import "server-only";
import type { AccountAction, Activity } from "@juno/shared";
import { prisma } from "@/lib/prisma";
import { markReadWhere, notify, notifyAll, removeNotifications } from "./service";
import { activityData, entityKey } from "./view";

// Which action creates, updates or deletes which notification (#142). The
// subject asks for notifications of ALL creation, update and deletion actions;
// the rule, documented in docs/realtime/events.md, is: every create, update
// or delete in JUNO notifies the user it affects, notifies the account owner
// (a security trail), or removes the notifications that no longer make sense.
// Called by the services and routes after their action was saved; like
// `notify`, nothing here throws.

/** Account created (sign-up, or first login with 42). Not live: no tab of theirs is open yet. */
export function notifyWelcome(userId: string) {
  return notify({ userId, type: "welcome", data: {}, live: false });
}

/** A friend request was sent: the addressee is told. */
export function notifyFriendRequest(requesterId: string, addresseeId: string, requestId: number) {
  return notify({
    userId: addresseeId,
    actorId: requesterId,
    type: "friend_request",
    data: { requestId },
    entityKey: entityKey.friendRequest(requestId),
  });
}

/**
 * A request was accepted (or both asked each other): the requester is told.
 * The accepter's request notification is done, and an old "removed you" from
 * the same person is no longer true. (The requester's own "removed you" is the
 * row with the same key: the new notification replaces it.)
 */
export async function notifyFriendAccepted(accepterId: string, requesterId: string) {
  await removeNotifications({
    userId: accepterId,
    actorId: requesterId,
    type: { in: ["friend_request", "friend_removed"] },
  });
  await notify({
    userId: requesterId,
    actorId: accepterId,
    type: "friend_accepted",
    data: {},
    entityKey: entityKey.friendship(accepterId),
  });
}

/**
 * A pending request was declined or cancelled. Nobody is told (most social
 * networks do not announce a refusal); the addressee's notification is removed.
 */
export function clearFriendRequest(requestId: number) {
  return removeNotifications({ entityKey: entityKey.friendRequest(requestId) });
}

/**
 * A friendship was removed. Everything one of them caused for the other goes
 * (their activity and messages are no longer visible to each other), then the
 * other user is told.
 */
export async function notifyFriendRemoved(removerId: string, otherId: string) {
  await removeNotifications({
    OR: [
      { userId: removerId, actorId: otherId },
      { userId: otherId, actorId: removerId },
    ],
  });
  await notify({
    userId: otherId,
    actorId: removerId,
    type: "friend_removed",
    data: {},
    entityKey: entityKey.friendship(removerId),
  });
}

/**
 * A message was sent: one notification per conversation, with the number of
 * unread messages, updated by each new message instead of one per message.
 */
export async function notifyMessage(senderId: string, receiverId: string) {
  try {
    const count = await prisma.message.count({ where: { senderId, receiverId, readAt: null } });
    // Already read meanwhile (the receiver has the conversation open).
    if (count === 0) {
      return;
    }
    await notify({
      userId: receiverId,
      actorId: senderId,
      type: "message",
      data: { count },
      entityKey: entityKey.conversation(senderId),
    });
  } catch (error) {
    console.error(`notifications: message notification not saved (${error instanceof Error ? error.name : "unknown"})`);
  }
}

/** The conversation was read: its notification is read too. */
export function readConversationNotification(userId: string, friendId: string) {
  return markReadWhere(userId, { entityKey: entityKey.conversation(friendId) });
}

/**
 * A friend added, moved, watched or rated a movie: each friend is told, one
 * notification per friend and movie (the newest action replaces the older one).
 */
export function notifyFriendActivity(actorId: string, friendIds: readonly string[], activity: Activity) {
  const data = activityData(activity);
  return notifyAll(
    friendIds.map((userId) => ({
      userId,
      actorId,
      type: "friend_activity" as const,
      data,
      entityKey: entityKey.activity(actorId, activity.movie.tmdbId),
    })),
  );
}

/**
 * A movie left a list (and its rating), or only the rating was removed: the
 * friends' notifications about it point to something that is gone.
 * @param onlyRating - Rating removed, movie still in the list: only a rating notification goes.
 */
export function clearFriendActivity(actorId: string, tmdbId: number, onlyRating = false) {
  return removeNotifications({
    actorId,
    type: "friend_activity",
    entityKey: entityKey.activity(actorId, tmdbId),
    ...(onlyRating && { data: { path: ["kind"], equals: "rating" } }),
  });
}

/**
 * Something changed on my own account: I am told, in every open session. A
 * password change or a new API key I did not make is how a stolen session shows.
 */
export function notifyAccount(userId: string, action: AccountAction, name?: string) {
  return notify({ userId, type: "account", data: name === undefined ? { action } : { action, name } });
}
