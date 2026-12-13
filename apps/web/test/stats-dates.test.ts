import assert from "node:assert/strict";
import { test } from "node:test";

import { statsQuerySchema } from "@juno/shared";

import { addDays, fillMonths, fillWeeks, localToday, rangeStart, streaks, weekStart } from "../src/lib/stats/dates";
import { resolveTimeZone } from "../src/lib/timezone";

// Calendar rules of the stats page (#62, docs/product/stats.md).

test("weeks start on Monday, also across a month and a year", () => {
  assert.equal(weekStart("2026-12-13"), "2026-12-07"); // Sunday
  assert.equal(weekStart("2026-12-07"), "2026-12-07"); // Monday
  assert.equal(weekStart("2027-01-01"), "2026-12-28"); // Friday
});

test("adding days crosses daylight saving changes without losing a day", () => {
  assert.equal(addDays("2026-03-28", 2), "2026-03-30");
  assert.equal(addDays("2026-10-24", 2), "2026-10-26");
});

test("today depends on the time zone", () => {
  const now = new Date("2026-07-01T23:30:00Z");
  assert.equal(localToday(now, "UTC"), "2026-07-01");
  assert.equal(localToday(now, "Europe/Lisbon"), "2026-07-02"); // UTC+1 in summer
  assert.equal(localToday(now, "America/Sao_Paulo"), "2026-07-01");
});

test("each range covers whole weeks, this week included", () => {
  assert.equal(rangeStart("4w", "2026-12-13"), "2026-11-16");
  assert.equal(fillWeeks([], rangeStart("4w", "2026-12-13")!, "2026-12-13").length, 4);
  assert.equal(fillWeeks([], rangeStart("3m", "2026-12-13")!, "2026-12-13").length, 13);
  assert.equal(fillWeeks([], rangeStart("12m", "2026-12-13")!, "2026-12-13").length, 52);
  assert.equal(rangeStart("all", "2026-12-13"), null);
});

test("empty weeks are filled with 0", () => {
  assert.deepEqual(fillWeeks([{ start: "2026-11-30", count: 3 }], "2026-11-16", "2026-12-13"), [
    { start: "2026-11-16", count: 0 },
    { start: "2026-11-23", count: 0 },
    { start: "2026-11-30", count: 3 },
    { start: "2026-12-07", count: 0 },
  ]);
});

test("months run from the first one with data to this month, across the year", () => {
  assert.deepEqual(fillMonths([{ start: "2026-11-01", count: 2 }], "2027-01-05"), [
    { start: "2026-11-01", count: 2 },
    { start: "2026-12-01", count: 0 },
    { start: "2027-01-01", count: 0 },
  ]);
  assert.deepEqual(fillMonths([], "2027-01-05"), []);
});

test("streaks: current ends today or yesterday, longest is the longest run", () => {
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-10", "2026-12-12", "2026-12-13"];
  assert.deepEqual(streaks(days, "2026-12-13"), { current: 2, longest: 3 });
  assert.deepEqual(streaks(days, "2026-12-14"), { current: 2, longest: 3 }); // yesterday still counts
  assert.deepEqual(streaks(days, "2026-12-15"), { current: 0, longest: 3 });
  assert.deepEqual(streaks([], "2026-12-15"), { current: 0, longest: 0 });
  assert.deepEqual(streaks(["2026-02-28", "2026-03-01"], "2026-03-01"), { current: 2, longest: 2 });
});

test("time zone: valid IANA names pass, anything else is UTC", () => {
  assert.equal(resolveTimeZone("Europe/Lisbon"), "Europe/Lisbon");
  assert.equal(resolveTimeZone("America/Argentina/Buenos_Aires"), "America/Argentina/Buenos_Aires");
  assert.equal(resolveTimeZone("Etc/GMT+3"), "Etc/GMT+3");
  for (const bad of [undefined, null, "", "Not/AZone", "+01:00", "UTC'; DROP TABLE x;--", "a".repeat(80)]) {
    assert.equal(resolveTimeZone(bad), "UTC", String(bad));
  }
});

test("query: range defaults to 3m; unknown parameters and ranges are refused", () => {
  assert.deepEqual(statsQuerySchema.parse({}), { range: "3m", tz: undefined });
  assert.deepEqual(statsQuerySchema.parse({ range: "all", tz: "UTC" }), { range: "all", tz: "UTC" });
  assert.equal(statsQuerySchema.safeParse({ range: "1y" }).success, false);
  assert.equal(statsQuerySchema.safeParse({ userId: "someone-else" }).success, false);
});
