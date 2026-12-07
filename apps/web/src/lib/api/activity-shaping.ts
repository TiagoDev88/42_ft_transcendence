import type {
  Activity,
  ActivityFeedResponse,
  ActivityMovie,
  ListStatus,
} from "@juno/shared";
import { ratingValueSchema } from "@juno/shared";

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

function activityActor(user: ActivityUser) {
  return {
    id: user.id,
    username: user.username ?? user.name,
    name: user.name,
    image: user.image,
  };
}

function activityMovie(title: ActivityTitle): ActivityMovie {
  return {
    tmdbId: title.tmdbId,
    title: title.title,
    posterPath: title.posterPath,
  };
}

export function toTrackingActivity(record: TrackingActivityRecord): Activity {
  const updatedAt = record.updatedAt.toISOString();
  const base = {
    id: `tracking:${record.id}:${updatedAt}`,
    actor: activityActor(record.user),
    movie: activityMovie(record.title),
    createdAt: updatedAt,
  };

  return record.status === "watched"
    ? { ...base, kind: "watched", status: "watched" }
    : { ...base, kind: "list", status: record.status };
}

export function toRatingActivity(record: RatingActivityRecord): Activity {
  const value = ratingValueSchema.safeParse(record.value);
  if (!value.success) {
    throw new Error(`Invalid stored movie rating for title rating ${record.id}`);
  }

  const updatedAt = record.updatedAt.toISOString();
  return {
    id: `rating:${record.id}:${updatedAt}`,
    actor: activityActor(record.user),
    movie: activityMovie(record.title),
    kind: "rating",
    rating: value.data,
    createdAt: updatedAt,
  };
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
