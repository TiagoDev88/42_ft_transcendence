import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { inspect, styleText } from "node:util";

// Acceptance test for Advanced search (#220, module #13): Explore (filters,
// sorting, pagination), Search by name and the genre list, against a running
// stack, on the real TMDB. Run it through scripts/smoke/catalog-api.sh.
//
// TMDB's data changes every day, so the checks are properties of the results
// ("every movie has genre 35"), never exact movies. One temporary user, removed
// before and after the run; the real movie it puts in a list (Inception) stays,
// as any local copy. The search inside my lists (#219) is added when that task
// is done. Colors only in a terminal; NO_COLOR=1 turns them off.

const origin = process.env.JUNO_TEST_ORIGIN;
if (!origin) {
  throw new Error("JUNO_TEST_ORIGIN is required; run scripts/smoke/catalog-api.sh");
}

/** TMDB's genre id for Comedy. */
const COMEDY = 35;

/** A real TMDB movie, for my data on a search result. */
const INCEPTION = 27205;

const nonce = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const username = `c${nonce}_a`;
const email = `${username}@example.com`;
const password = `CatalogSmoke-${randomBytes(12).toString("hex")}`;
const today = new Date().toISOString().slice(0, 10);
let checks = 0;

/** Prints the title of a group of checks. */
function section(title) {
  console.log(`\n${styleText(["bold", "cyan"], title)}`);
}

/** Counts and prints one passed check. */
function pass(message) {
  checks += 1;
  console.log(`  ${styleText("green", "✓")} ${message}`);
}

/** A value on one line, for error messages. */
function show(value) {
  return inspect(value, { depth: null, breakLength: Infinity, colors: false });
}

/**
 * Checks the HTTP status of a result and counts it.
 * @param result - What {@link request} returned.
 * @param expected - The expected status.
 * @param label - What was asked, for the output.
 */
function expectStatus(result, expected, label) {
  assert.equal(
    result.status,
    expected,
    `${label}: expected HTTP ${expected}, got ${result.status} ${show(result.data)}`,
  );
  pass(`${label} → ${styleText("bold", String(expected))}`);
}

/**
 * Checks a 400 answer and the field names in its errors.
 * @param result - What {@link request} returned.
 * @param fields - The keys expected in `errors`.
 * @param label - What was asked, for the output.
 */
function expectInvalid(result, fields, label) {
  assert.equal(result.status, 400, `${label}: expected 400, got ${result.status} ${show(result.data)}`);
  assert.deepEqual(Object.keys(result.data.errors).sort(), [...fields].sort(), label);
  pass(`${label} → ${styleText("bold", "400")} (${fields.join(", ")})`);
}

/**
 * Checks that every movie of a page has a property, and that the page is not empty.
 * @param page - A `Paginated<MovieSummary>`.
 * @param property - What each movie must satisfy.
 * @param label - The property, for the output.
 */
function expectEveryMovie(page, property, label) {
  assert.ok(page.results.length > 0, `${label}: the page is empty`);
  const failing = page.results.filter((movie) => !property(movie));
  assert.deepEqual(failing, [], `${label}: these movies do not match`);
  pass(`${label} (${page.results.length} movies)`);
}

/**
 * Sends a request to the stack.
 * @param path - The path with its query string, e.g. "/api/catalog/explore?genre=35".
 * @param options - `user` (sends its session cookie), `method` and `body` (sent as JSON).
 * @returns The status and the parsed body (or its text).
 */
async function request(path, { user, method = "GET", body } = {}) {
  const headers = {};
  if (user) headers.cookie = user.cookie;
  const options = { method, headers };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(new URL(path, origin), options);
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: response.status, data, headers: response.headers };
}

/**
 * Registers the temporary user through the real sign-up (hashed password).
 * @returns The user's session cookie.
 */
async function register() {
  const result = await request("/api/register", {
    method: "POST",
    body: { username, email, password },
  });
  assert.equal(result.status, 201, `register ${username}: ${show(result.data)}`);
  const cookie = result.headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .join("; ");
  assert.ok(cookie, "registration returned no session cookie");
  return { cookie };
}

/**
 * Removes the temporary user; their lists and ratings go with them (Cascade).
 * Runs before the test too, because a run stopped with Ctrl-C skips the cleanup.
 * The credentials come from the postgres container, never from this script.
 */
function cleanup() {
  const result = spawnSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "postgres",
      "sh",
      "-c",
      'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
    ],
    { input: `DELETE FROM "user" WHERE email = '${email}';`, encoding: "utf8" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`psql failed: ${result.stderr}`);
}

/** The ids of a page's movies. */
function idsOf(page) {
  return page.results.map((movie) => movie.tmdbId);
}

/** Every catalog route answers 401 without a session. */
async function checkNoSession() {
  section("No session");
  for (const path of ["/api/catalog/genres", "/api/catalog/search?q=dune", "/api/catalog/explore"]) {
    expectStatus(await request(path), 401, `GET ${path}`);
  }
}

/**
 * The genre list: TMDB's movie genres, with Comedy.
 * @param user - The logged-in user.
 */
async function checkGenres(user) {
  section("Genres");
  const genres = await request("/api/catalog/genres", { user });
  expectStatus(genres, 200, "GET /api/catalog/genres");
  assert.ok(genres.data.some((genre) => genre.id === COMEDY && genre.name === "Comedy"), "no Comedy");
  pass(`${genres.data.length} genres, Comedy is ${COMEDY}`);
}

/**
 * Explore: each filter, the sort orders, pagination, everything combined,
 * and the invalid inputs of the demo script.
 * @param user - The logged-in user.
 */
async function checkExplore(user) {
  section("Explore");
  const explore = (query) => request(`/api/catalog/explore${query}`, { user });

  const first = await explore("");
  expectStatus(first, 200, "no parameters (popular, page 1)");
  assert.ok(first.data.results.length <= 20 && first.data.totalPages <= 500, show(first.data));
  pass("20 movies per page at most, 500 pages at most");

  const second = await explore("?page=2");
  assert.deepEqual(idsOf(first.data).filter((id) => idsOf(second.data).includes(id)), []);
  pass("pages 1 and 2 share no movie");

  expectEveryMovie((await explore(`?genre=${COMEDY}`)).data, (movie) => movie.genreIds.includes(COMEDY), `genre=${COMEDY}: every movie has genre ${COMEDY}`);
  expectEveryMovie((await explore("?minRating=8")).data, (movie) => movie.voteAverage >= 8, "minRating=8: every TMDB rating is 8 or more");
  expectEveryMovie((await explore("?sort=recent")).data, (movie) => movie.releaseDate !== null && movie.releaseDate <= today, "sort=recent: no movie released after today");

  const combined = await explore(`?genre=${COMEDY}&year=2019&minRating=7&sort=top&page=1`);
  expectStatus(combined, 200, "genre + year + minRating + sort + page in one request");
  expectEveryMovie(
    combined.data,
    (movie) => movie.genreIds.includes(COMEDY) && movie.releaseDate?.startsWith("2019") && movie.voteAverage >= 7,
    "every movie is a 2019 comedy rated 7 or more",
  );

  expectInvalid(await explore("?sort=oldest&minRating=11&page=501"), ["minRating", "page", "sort"], "sort=oldest, minRating=11, page=501");
  expectInvalid(await explore("?year=1800"), ["year"], "year=1800");
  expectInvalid(await explore("?genre=abc"), ["genre"], "genre=abc");
  const unknown = await explore("?genre=999999");
  expectInvalid(unknown, ["genre"], "genre=999999 (not a TMDB genre)");
  assert.equal(unknown.data.errors.genre, "Unknown genre");
  pass("an unknown genre is refused, not answered with unfiltered movies");
}

/**
 * Search by name: pagination and the invalid inputs.
 * @param user - The logged-in user.
 */
async function checkSearch(user) {
  section("Search by name");
  const search = (query) => request(`/api/catalog/search${query}`, { user });

  const page1 = await search("?q=batman");
  const page2 = await search("?q=batman&page=2");
  expectStatus(page1, 200, "q=batman");
  expectStatus(page2, 200, "q=batman, page 2");
  assert.ok(page1.data.totalPages >= 2, "batman has less than 2 pages");
  assert.deepEqual(idsOf(page1.data).filter((id) => idsOf(page2.data).includes(id)), []);
  pass("pages 1 and 2 share no movie");

  expectInvalid(await search(""), ["q"], "no q");
  expectInvalid(await search("?q=%20%20%20"), ["q"], "q with only spaces");
  expectInvalid(await search(`?q=${"a".repeat(101)}`), ["q"], "q of 101 characters");
  expectInvalid(await search("?q=dune&page=501"), ["page"], "page=501");
}

/**
 * My list and my rating on a search result: Inception, watched and rated 4.
 * @param user - The logged-in user.
 */
async function checkMyData(user) {
  section("My data on the results");
  await request("/api/me/lists/watched/movies", { user, method: "POST", body: { tmdbId: INCEPTION } });
  await request(`/api/me/movies/${INCEPTION}/rating`, { user, method: "PUT", body: { value: 4 } });

  const found = await request("/api/catalog/search?q=inception", { user });
  expectStatus(found, 200, "q=inception");
  const mine = found.data.results.find((movie) => movie.tmdbId === INCEPTION);
  assert.ok(mine, "Inception is not in the results");
  assert.deepEqual([mine.myStatus, mine.myRating], ["watched", 4]);
  pass("Inception shows myStatus watched and myRating 4");
  const others = found.data.results.filter((movie) => movie.tmdbId !== INCEPTION);
  assert.ok(others.every((movie) => movie.myStatus === null && movie.myRating === null));
  pass(`the other ${others.length} results have no list and no rating`);
}

/** Runs every check in order, with a fresh user. */
async function run() {
  section("Setup");
  cleanup();
  const user = await register();
  pass("one temporary user");

  await checkNoSession();
  await checkGenres(user);
  await checkExplore(user);
  await checkSearch(user);
  await checkMyData(user);
}

let testError;
let cleanupError;
try {
  await run();
} catch (error) {
  testError = error;
} finally {
  try {
    cleanup();
  } catch (error) {
    cleanupError = error;
  }
}

console.log("");
if (testError) {
  console.error(`${styleText(["bold", "red"], "✗ FAILED:")} ${testError.message}`);
  if (testError instanceof assert.AssertionError) {
    console.error(`  ${styleText("green", "expected:")} ${show(testError.expected)}`);
    console.error(`  ${styleText("red", "actual:  ")} ${show(testError.actual)}`);
  }
}
if (cleanupError) {
  console.error(`${styleText(["bold", "red"], "✗ cleanup failed:")}`, cleanupError);
}
if (testError || cleanupError) {
  process.exitCode = 1;
} else {
  console.log(
    styleText(["bold", "green"], `✓ catalog-api: all ${checks} checks passed`) +
      styleText("dim", " · temporary data removed"),
  );
}
