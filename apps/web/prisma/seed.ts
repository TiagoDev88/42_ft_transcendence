// The seed (#140): fills the database with the demo data of seed-data.ts.
// It needs the database and TMDB, and runs only with SEED_DEMO_DATA=true.
// Two ways to run it (docs/database/prisma_guide.md, section 7):
// - `prisma db seed`, by hand: the demo users are deleted (their lists, ratings,
//   friendships and messages go with them) and created from zero.
// - with `--if-missing`, on every `make`: it does nothing when a demo user
//   exists, so what people did with the demo users is kept.
// Other users always stay. TMDB and the check for taken usernames come before
// the delete, so when one of them fails the old demo data is still there.
// Lists, ratings and messages are written with Prisma, not with the services:
// the services date everything "now" and send live events. The rules of the
// services are checked on the data by test/seed-data.test.ts.
import type { Genre, ListStatus } from "@juno/shared";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { upsertLocalTitle } from "@/lib/services/local-title";
import { tmdbGetGenres, tmdbGetMovie } from "@/lib/tmdb-api/movies";
import type { CatalogMovieDetails } from "@/lib/tmdb-api/normalize";
import {
  DEMO_CONVERSATIONS,
  DEMO_FRIENDSHIPS,
  DEMO_PASSWORD,
  DEMO_USERS,
  JOINED_DAYS_AGO,
  MOVIES,
  type DemoConversation,
  type DemoUser,
  type DemoUsername,
  type MovieKey,
} from "./seed-data";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Time between two messages of a conversation. */
const MESSAGE_GAP_MS = 2 * MINUTE_MS;

/** Creates the demo users only when none exists, instead of recreating them. */
const IF_MISSING_FLAG = "--if-missing";

type Catalog = { genres: Genre[]; movies: Map<MovieKey, CatalogMovieDetails> };
type TitleIds = Map<MovieKey, number>;
type UserIds = Map<DemoUsername, string>;

async function main(): Promise<void> {
  requireOptIn();
  if (process.argv.includes(IF_MISSING_FLAG) && (await anyDemoUserExists())) {
    console.log("Seed skipped: the demo users already exist.");
    return;
  }
  await refuseTakenUsernames();
  const catalog = await fetchCatalog();
  const titleIds = await storeCatalog(catalog);
  const userIds = await recreateUsers();
  for (const user of DEMO_USERS) {
    await createLists(user, idOf(userIds, user.username), titleIds);
  }
  await createFriendships(userIds);
  await createMessages(userIds);
  console.log(`Seed done: ${DEMO_USERS.length} demo users, ${titleIds.size} movies, ${catalog.genres.length} genres.`);
}

/** The password of the demo users is in the repository: they exist only where someone asked for them. */
function requireOptIn(): void {
  if (process.env.SEED_DEMO_DATA !== "true") {
    throw new Error("The seed runs only with SEED_DEMO_DATA=true.");
  }
}

/** One is enough: if someone deleted Ana, the other demo users are still in use. */
async function anyDemoUserExists(): Promise<boolean> {
  const count = await prisma.user.count({
    where: { email: { in: DEMO_USERS.map((user) => user.email) } },
  });
  return count > 0;
}

/** Stops when another account uses a demo username: sign up would fail after the delete. */
async function refuseTakenUsernames(): Promise<void> {
  const taken = await prisma.user.findMany({
    where: {
      username: { in: DEMO_USERS.map((user) => user.username) },
      email: { notIn: DEMO_USERS.map((user) => user.email) },
    },
    select: { username: true },
  });
  if (taken.length > 0) {
    throw new Error(`Usernames already taken: ${taken.map((user) => user.username).join(", ")}`);
  }
}

/**
 * Reads the genres and the demo movies from TMDB, one request at a time
 * (using_tmdb.md, section 8). Writes nothing.
 */
async function fetchCatalog(): Promise<Catalog> {
  const genres = await tmdbGetGenres();
  const movies: Catalog["movies"] = new Map();
  for (const key of Object.keys(MOVIES) as MovieKey[]) {
    const movie = await tmdbGetMovie(MOVIES[key]);
    console.log(`${key} → ${movie.title} (${movie.releaseDate?.slice(0, 4) ?? "no date"})`);
    movies.set(key, movie);
  }
  return { genres, movies };
}

/** Stores all the genres and the demo movies, or refreshes the ones already there. */
async function storeCatalog({ genres, movies }: Catalog): Promise<TitleIds> {
  for (const { id: tmdbId, name } of genres) {
    await prisma.genre.upsert({ where: { tmdbId }, create: { tmdbId, name }, update: { name } });
  }
  const titleIds: TitleIds = new Map();
  for (const [key, movie] of movies) {
    titleIds.set(key, await upsertLocalTitle(movie));
  }
  return titleIds;
}

/** Deletes the demo users, found by email, and signs them up again. */
async function recreateUsers(): Promise<UserIds> {
  await prisma.user.deleteMany({ where: { email: { in: DEMO_USERS.map((user) => user.email) } } });
  const userIds: UserIds = new Map();
  for (const user of DEMO_USERS) {
    userIds.set(user.username, await createUser(user));
  }
  return userIds;
}

/**
 * Signs up one user through Better Auth, which hashes the password, then
 * writes what sign up does not ask. The session that sign up opens is deleted:
 * nobody is using it.
 * @returns The new user's id.
 */
async function createUser({ username, email, name, bio }: DemoUser): Promise<string> {
  const { user } = await auth.api.signUpEmail({ body: { username, email, name, password: DEMO_PASSWORD } });
  await prisma.user.update({
    where: { id: user.id },
    data: { bio, createdAt: daysAgo(JOINED_DAYS_AGO), sessions: { deleteMany: {} } },
  });
  return user.id;
}

/** Writes the four lists of one user, and the ratings of the movies that have one. */
async function createLists(user: DemoUser, userId: string, titleIds: TitleIds): Promise<void> {
  const statuses = Object.keys(user.lists) as ListStatus[];
  const entries = statuses.flatMap((status) =>
    user.lists[status].map(({ movie, daysAgo: days, rating }) => ({
      titleId: idOf(titleIds, movie),
      status,
      date: daysAgo(days),
      rating,
    })),
  );
  await prisma.tracking.createMany({
    data: entries.map(({ titleId, status, date }) => ({
      userId,
      titleId,
      status,
      watchedAt: status === "watched" ? date : null,
      updatedAt: date,
    })),
  });
  await prisma.titleRating.createMany({
    data: entries.flatMap(({ titleId, date, rating }) =>
      rating === undefined ? [] : [{ userId, titleId, value: rating, createdAt: date, updatedAt: date }],
    ),
  });
}

async function createFriendships(userIds: UserIds): Promise<void> {
  await prisma.friendship.createMany({
    data: DEMO_FRIENDSHIPS.map(({ requester, addressee, status, daysAgo: days }) => ({
      requesterId: idOf(userIds, requester),
      addresseeId: idOf(userIds, addressee),
      status,
      createdAt: daysAgo(days),
    })),
  });
}

async function createMessages(userIds: UserIds): Promise<void> {
  await prisma.message.createMany({
    data: DEMO_CONVERSATIONS.flatMap((conversation) => messageRows(conversation, userIds)),
  });
}

/** The rows of one conversation. The last message is the one sent `daysAgo`, so none is in the future. */
function messageRows({ between, daysAgo: days, lines, lastUnread }: DemoConversation, userIds: UserIds) {
  const [first, second] = between;
  const lastIndex = lines.length - 1;
  return lines.map(({ from, content }, index) => {
    const createdAt = new Date(daysAgo(days).getTime() - (lastIndex - index) * MESSAGE_GAP_MS);
    return {
      senderId: idOf(userIds, from),
      receiverId: idOf(userIds, from === first ? second : first),
      content,
      createdAt,
      readAt: lastUnread && index === lastIndex ? null : createdAt,
    };
  });
}

/** This moment, `days` days ago. */
function daysAgo(days: number): Date {
  return new Date(Date.now() - days * DAY_MS);
}

/** The id stored under `key`; a missing one is a bug in the seed, so it stops. */
function idOf<Key extends string, Id>(ids: Map<Key, Id>, key: Key): Id {
  const id = ids.get(key);
  if (id === undefined) {
    throw new Error(`The seed has no id for "${key}"`);
  }
  return id;
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
