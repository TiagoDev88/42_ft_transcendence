import "server-only";
import type { Activity, EventUser } from "@juno/shared";
import { getFriendIds } from "@/lib/api/friends";
import { prisma } from "@/lib/prisma";
import { notifyFriendActivity } from "@/lib/notifications/triggers";
import { emitEvent } from "@/lib/realtime/emit-event";

// Sends `activity:new` to a user's friends (#208, docs/realtime/events.md)
// after a list or rating change was saved. Called by the list and rating
// services, after their transaction, so the website and the Public API both
// reach the live feed (#118) and no event describes a change that was not saved.
// It never fails the request: Edgar's `emitEvent` already logs and returns
// when realtime is down, and reading the actor or the friends is caught here
// (ADR-0003: the change is saved even when realtime is not).

/**
 * Sends one activity to the user's accepted friends; with no friends, nothing.
 * @param userId - The user who made the change.
 * @param buildPayload - Builds the event from the actor (`listActivity` or
 * `ratingActivity`), so the caller only gives the movie and the saved row.
 */
export async function notifyFriends(
  userId: string,
  buildPayload: (actor: EventUser) => Activity,
): Promise<void> {
  try {
    const [actor, friendIds] = await Promise.all([findActor(userId), getFriendIds(userId)]);
    if (!actor || friendIds.length === 0) {
      return;
    }
    const activity = buildPayload(actor);
    await emitEvent("activity:new", activity, friendIds);
    // The same change, as a notification each friend keeps (#142).
    await notifyFriendActivity(userId, friendIds, activity);
  } catch (error) {
    console.error(
      `activity: event of user ${userId} not sent (${error instanceof Error ? error.name : "unknown"})`,
    );
  }
}

/** The user as the feed shows them; `name` stands in for a missing username, as in Edgar's chat. */
async function findActor(userId: string): Promise<EventUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, name: true, image: true },
  });
  return user ? { ...user, username: user.username ?? user.name } : null;
}
