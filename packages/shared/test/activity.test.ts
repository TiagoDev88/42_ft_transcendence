import assert from "node:assert/strict";
import { test } from "node:test";
import { activityFeedQuerySchema } from "../src/index.js";

test("activity feed defaults to 20 and accepts since and a custom limit", () => {
  assert.deepEqual(activityFeedQuerySchema.parse({}), {
    since: undefined,
    limit: 20,
  });
  assert.deepEqual(
    activityFeedQuerySchema.parse({
      since: "2026-12-03T22:00:00.000Z",
      limit: "50",
    }),
    { since: "2026-12-03T22:00:00.000Z", limit: 50 },
  );
});

test("activity feed rejects invalid limits, timestamps, and unknown parameters", () => {
  for (const query of [
    { limit: "0" },
    { limit: "51" },
    { limit: "01" },
    { since: "yesterday" },
    { offset: "1" },
  ]) {
    assert.equal(activityFeedQuerySchema.safeParse(query).success, false);
  }
});
