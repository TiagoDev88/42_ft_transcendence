import assert from "node:assert/strict";
import { test } from "node:test";
import type { Activity } from "@juno/shared";
import {
  newestFirst,
  toActivityFeedResponse,
  toRatingActivity,
  toTrackingActivity,
} from "../src/lib/api/activity-shaping";

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "maya",
  name: "Maya",
  image: null,
};

const title = {
  tmdbId: 27205,
  title: "Inception",
  posterPath: "/inception.jpg",
};

const updatedAt = new Date("2026-12-03T22:00:00.000Z");

test("tracking activity identifies watched actions and uses stable row IDs", () => {
  assert.deepEqual(
    toTrackingActivity({
      id: 42,
      status: "watched",
      updatedAt,
      user,
      title,
    }),
    {
      id: "tracking:42:2026-12-03T22:00:00.000Z",
      actor: user,
      movie: title,
      kind: "watched",
      status: "watched",
      createdAt: "2026-12-03T22:00:00.000Z",
    },
  );
});

test("rating activity validates stored values and supplies the event contract", () => {
  const activity = toRatingActivity({
    id: 7,
    value: 5,
    updatedAt,
    user: { ...user, username: null },
    title,
  });

  assert.deepEqual(activity, {
    id: "rating:7:2026-12-03T22:00:00.000Z",
    actor: { ...user, username: "Maya" },
    movie: title,
    kind: "rating",
    rating: 5,
    createdAt: "2026-12-03T22:00:00.000Z",
  });
  assert.throws(
    () =>
      toRatingActivity({
        id: 8,
        value: 6,
        updatedAt,
        user,
        title,
      }),
    /Invalid stored movie rating/,
  );
});

test("activity sources are merged newest first with a stable tie break", () => {
  const older = toTrackingActivity({
    id: 1,
    status: "watching",
    updatedAt: new Date("2026-12-03T21:59:00.000Z"),
    user,
    title,
  });
  const newer = toRatingActivity({
    id: 2,
    value: 4,
    updatedAt,
    user,
    title,
  });
  const tie = { ...newer, id: "activity:tie" } satisfies Activity;

  assert.deepEqual(newestFirst([older, tie, newer]), [tie, newer, older]);
});

test("feed response sorts merged sources before applying the requested limit", () => {
  const first = toTrackingActivity({
    id: 1,
    status: "watching",
    updatedAt,
    user,
    title,
  });
  const second = toRatingActivity({
    id: 2,
    value: 4,
    updatedAt: new Date("2026-12-03T22:01:00.000Z"),
    user,
    title,
  });
  const third = toTrackingActivity({
    id: 3,
    status: "dropped",
    updatedAt: new Date("2026-12-03T22:02:00.000Z"),
    user,
    title,
  });

  assert.deepEqual(toActivityFeedResponse([first, second, third], 2), {
    activities: [third, second],
  });
});
