import type {
  Activity,
  ActivityFeedResponse,
  ActivityMovie,
  EventUser,
  ListStatus,
} from "@juno/shared";
import { ratingValueSchema } from "@juno/shared";
import { listActivity, ratingActivity } from "@/lib/services/activity-payload";

type ActivityUser = {
  id: string;
  username: string | null;
  name: string;
  image: string | null;
};

type ActivityTitle = ActivityMovie;

export type TrackingActivityRecord = {
  id: number;
  status: ListStatus;
  updatedAt: Date;
  user: ActivityUser;
  title: ActivityTitle;
};

export type RatingActivityRecord = {
  id: number;
  value: number;
  updatedAt: Date;
  user: ActivityUser;
  title: ActivityTitle;
};

function activityActor(user: ActivityUser): EventUser {
  return {
    id: user.id,
    username: user.username ?? user.name,
    name: user.name,
    image: user.image,
  };
}

export function toTrackingActivity(record: TrackingActivityRecord): Activity {
  return listActivity(
    activityActor(record.user),
    record.title,
    { id: record.id, updatedAt: record.updatedAt },
    record.status,
  );
}

export function toRatingActivity(record: RatingActivityRecord): Activity {
  const value = ratingValueSchema.safeParse(record.value);
  if (!value.success) {
    throw new Error(`Invalid stored movie rating for title rating ${record.id}`);
  }

  return ratingActivity(
    activityActor(record.user),
    record.title,
    { id: record.id, updatedAt: record.updatedAt },
    value.data,
  );
}

export function newestFirst(activities: Activity[]): Activity[] {
  return [...activities].sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

export function toActivityFeedResponse(
  activities: Activity[],
  limit: number,
): ActivityFeedResponse {
  return { activities: newestFirst(activities).slice(0, limit) };
}
