import "server-only";
import type {
  Activity,
  ActivityFeedQuery,
  ActivityFeedResponse,
} from "@juno/shared";
import { getFriendIds } from "@/lib/api/friends";
import { emitEvent } from "@/lib/realtime/emit-event";
import { prisma } from "@/lib/prisma";
import {
  toActivityFeedResponse,
  toRatingActivity,
  toTrackingActivity,
} from "@/lib/api/activity-shaping";

export async function publishActivityToFriends(
  actorId: string,
  activity: Activity,
): Promise<void> {
  let friendIds: string[];
  try {
    friendIds = await getFriendIds(actorId);
  } catch (error) {
    console.error("Could not load friends for activity event:", error);
    return;
  }

  await emitEvent("activity:new", activity, friendIds);
}

const TRACKING_ACTIVITY_SELECT = {
  id: true,
  status: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      username: true,
      name: true,
      image: true,
    },
  },
  title: {
    select: {
      tmdbId: true,
      title: true,
      posterPath: true,
    },
  },
} as const;

const RATING_ACTIVITY_SELECT = {
  id: true,
  value: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      username: true,
      name: true,
      image: true,
    },
  },
  title: {
    select: {
      tmdbId: true,
      title: true,
      posterPath: true,
    },
  },
} as const;

export async function getActivity(
  userId: string,
  query: ActivityFeedQuery,
): Promise<ActivityFeedResponse> {
  const friendIds = await getFriendIds(userId);
  if (friendIds.length === 0) {
    return { activities: [] };
  }

  const updatedAt = query.since
    ? { gte: new Date(query.since) }
    : undefined;
  const where = {
    userId: { in: friendIds },
    ...(updatedAt ? { updatedAt } : {}),
  };
  const [trackingRows, ratingRows] = await Promise.all([
    prisma.tracking.findMany({
      where,
      select: TRACKING_ACTIVITY_SELECT,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: query.limit,
    }),
    prisma.titleRating.findMany({
      where,
      select: RATING_ACTIVITY_SELECT,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: query.limit,
    }),
  ]);

  return toActivityFeedResponse([
    ...trackingRows.map(toTrackingActivity),
    ...ratingRows.map(toRatingActivity),
  ], query.limit);
}
