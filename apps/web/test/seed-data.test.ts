// Unit tests of the demo data (#140). The seed writes it straight to the
// database, without the services, so nothing else would refuse wrong data:
// these tests check the rules of the services and what the demo needs.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { sendMessageSchema, signUpSchema, updateProfileSchema } from "@juno/shared";
import {
  DEMO_CONVERSATIONS,
  DEMO_FRIENDSHIPS,
  DEMO_PASSWORD,
  DEMO_USERS,
  JOINED_DAYS_AGO,
  MOVIES,
  type DemoUser,
} from "../prisma/seed-data";

const LIST_PAGE_SIZE = 20;
const DAYS_PER_WEEK = 7;

const allMovies = (user: DemoUser) => Object.values(user.lists).flat();

/** The same text for (a, b) and (b, a): a friendship has no direction. */
const pairOf = (a: string, b: string) => [a, b].sort().join(" + ");

/** The values that appear more than once. */
const repeated = <T>(values: T[]) => values.filter((value, index) => values.indexOf(value) !== index);

const isPastDay = (daysAgo: number) => Number.isInteger(daysAgo) && daysAgo >= 0 && daysAgo < JOINED_DAYS_AGO;

test("every user passes the rules of sign up and Edit profile", () => {
  for (const { username, email, name, bio } of DEMO_USERS) {
    assert.ok(signUpSchema.safeParse({ username, email, password: DEMO_PASSWORD }).success, username);
    assert.ok(updateProfileSchema.safeParse({ name, bio }).success, username);
  }
});

test("no username or email is repeated", () => {
  assert.deepEqual(repeated(DEMO_USERS.map((user) => user.username)), []);
  assert.deepEqual(repeated(DEMO_USERS.map((user) => user.email)), []);
});

test("no two movies have the same TMDB id", () => {
  assert.deepEqual(repeated(Object.values(MOVIES)), []);
});

test("a movie is in one list at most", () => {
  for (const user of DEMO_USERS) {
    assert.deepEqual(repeated(allMovies(user).map((entry) => entry.movie)), [], user.username);
  }
});

test("everything happened after the users signed up, and nothing in the future", () => {
  const moments = [...DEMO_USERS.flatMap(allMovies), ...DEMO_FRIENDSHIPS, ...DEMO_CONVERSATIONS];
  assert.deepEqual(moments.filter((moment) => !isPastDay(moment.daysAgo)), []);
});

test("nobody is their own friend, and a pair has one friendship in any direction", () => {
  for (const { requester, addressee } of DEMO_FRIENDSHIPS) {
    assert.notEqual(requester, addressee);
  }
  assert.deepEqual(repeated(DEMO_FRIENDSHIPS.map((f) => pairOf(f.requester, f.addressee))), []);
});

test("only accepted friends talk, and only after becoming friends", () => {
  for (const { between, daysAgo } of DEMO_CONVERSATIONS) {
    const pair = pairOf(...between);
    const friendship = DEMO_FRIENDSHIPS.find((f) => pairOf(f.requester, f.addressee) === pair);
    assert.equal(friendship?.status, "accepted", pair);
    assert.ok(friendship.daysAgo > daysAgo, pair);
  }
});

test("a conversation has valid messages, all from its two friends", () => {
  const content = sendMessageSchema.shape.content;
  for (const { between, lines } of DEMO_CONVERSATIONS) {
    assert.ok(lines.length > 0);
    for (const line of lines) {
      assert.ok(between.includes(line.from), line.content);
      assert.equal(content.safeParse(line.content).data, line.content);
    }
  }
});

test("the demo has a list with two pages, watched over several weeks", () => {
  const watched = DEMO_USERS.map((user) => user.lists.watched);
  const longest = watched.reduce((a, b) => (b.length > a.length ? b : a));
  assert.ok(longest.length > LIST_PAGE_SIZE);
  const weeks = new Set(longest.map((entry) => Math.floor(entry.daysAgo / DAYS_PER_WEEK)));
  assert.ok(weeks.size >= 4, `only ${weeks.size} weeks`);
});

test("the demo has a friend request to answer", () => {
  assert.ok(DEMO_FRIENDSHIPS.some((friendship) => friendship.status === "pending"));
});
