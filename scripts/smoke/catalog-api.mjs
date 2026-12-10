import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { inspect, styleText } from "node:util";

// Acceptance test for Advanced search (#220, module #13): Explore (filters,
// sorting, pagination), Search by name and the genre list, on the real TMDB,
// and the search inside my lists (#219), on our database. Run it through
// scripts/smoke/catalog-api.sh, against a running stack.
//
// TMDB's data changes every day, so the checks are properties of the results
// ("every movie has genre 35"), never exact movies. Two temporary users, A and
// B, removed before and after the run: the TMDB pages are cached for everyone,
// so B proves that A's list and rating never leak through the cache. The real
// movie A puts in a list (Inception) stays, as any local copy. The search in my
// lists uses fake stored movies and genres (TMDB ids from 2100000501, far from
// real ones), so its results are exact; they are removed too. A TMDB failure (502)
// and too many requests (503) cannot be caused on demand: the unit tests cover
// them. Colors only in a terminal; NO_COLOR=1 turns them off.

const origin = process.env.JUNO_TEST_ORIGIN;
if (!origin) {
  throw new Error("JUNO_TEST_ORIGIN is required; run scripts/smoke/catalog-api.sh");
}

/** TMDB's genre id for Comedy. */
const COMEDY = 35;

/** A real TMDB movie, for my data on a search result. */
const INCEPTION = 27205;

/**
 * How far a rating may be from its place or limit. TMDB sorts and filters with
 * an index that is updated after the ratings themselves, so a few thousandths
 * may not match (seen on 9 Dec 2026: 8.5, then 8.504, with `sort=top`).
 */
const RATING_LAG = 0.05;

/** How many requests are sent at the same moment in the parallel checks. */
const CROWD = 10;

/** Fake genres for the lists, and a genre id that no movie has. */
const [SPACE, DRAMA, NO_SUCH_GENRE] = [2100000501, 2100000502, 2100000599];

/**
 * A's `watched` list, last change first. The titles differ in what the search
 * must get right: capitals, accents, and `%` and `_`, which mean "anything" in
 * a SQL pattern ("100%" must not find "100 Wolves").
 */
const WATCHED = [
  { tmdbId: 2100000511, title: "Smoke Dune", releaseDate: "2021-09-15", genres: [SPACE] },
  { tmdbId: 2100000512, title: "smoke dune: part two", releaseDate: "2024-02-27", genres: [SPACE, DRAMA] },
  { tmdbId: 2100000513, title: "Smoke École", releaseDate: null, genres: [DRAMA] },
  { tmdbId: 2100000514, title: "Smoke 100% Wolf", releaseDate: "2020-05-29", genres: [] },
  { tmdbId: 2100000515, title: "Smoke 100 Wolves", releaseDate: "1990-01-01", genres: [] },
  { tmdbId: 2100000516, title: "Smoke A_B", releaseDate: "2000-01-01", genres: [DRAMA] },
  { tmdbId: 2100000517, title: "Smoke AxB", releaseDate: "2010-01-01", genres: [DRAMA] },
];
const [DUNE, DUNE_TWO, ECOLE, WOLF, WOLVES, A_B, AXB] = WATCHED.map((movie) => movie.tmdbId);

/** Matches "dune" too, but it is in A's `dropped` list. */
const DUNE_DROPPED = { tmdbId: 2100000521, title: "Smoke Dune Dropped", releaseDate: null, genres: [SPACE] };

/** Matches "dune" too, but only B has it, in `watched`. */
const DUNE_OF_B = { tmdbId: 2100000522, title: "Smoke Dune of B", releaseDate: null, genres: [SPACE] };

/** 25 movies (two pages) with the same title, date and last change: only a tiebreak orders them. */
const TWINS = Array.from({ length: 25 }, (_, i) => ({
  tmdbId: 2100000601 + i,
  title: "Smoke Twin",
  releaseDate: "2015-05-05",
  genres: [DRAMA],
}));

/** Every fake movie, for the setup and the cleanup. */
const FAKE_MOVIES = [...WATCHED, DUNE_DROPPED, DUNE_OF_B, ...TWINS];

/** The fields of a movie card in the contract (`MovieSummary`), in alphabetical order. */
const MOVIE_FIELDS = [
  "genreIds",
  "myRating",
  "myStatus",
  "posterPath",
  "releaseDate",
  "title",
  "tmdbId",
  "voteAverage",
];

const nonce = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const usernames = ["a", "b"].map((suffix) => `c${nonce}_${suffix}`);
const emails = usernames.map((username) => `${username}@example.com`);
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

/** Prints a note that is not a check. */
function info(message) {
  console.log(`  ${styleText("dim", message)}`);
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
 * Checks that a value equals what is expected and counts it.
 * @param actual - The value found.
 * @param expected - The value expected (compared deeply).
 * @param label - What is checked, for the output.
 */
function expectEqual(actual, expected, label) {
  assert.deepEqual(actual, expected, label);
  pass(`${label} = ${styleText("bold", show(expected))}`);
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
 * Checks that a request answered 200, that its page is not empty, and that
 * every movie has a property.
 * @param result - What {@link request} returned for a `Paginated<MovieSummary>`.
 * @param property - What each movie must satisfy.
 * @param label - The property, for the output.
 */
function expectEveryMovie(result, property, label) {
  assert.equal(result.status, 200, `${label}: got ${result.status} ${show(result.data)}`);
  const page = result.data;
  assert.ok(page.results.length > 0, `${label}: the page is empty`);
  const failing = page.results.filter((movie) => !property(movie));
  assert.deepEqual(failing, [], `${label}: these movies do not match`);
  pass(`${label} (${page.results.length} movies)`);
}

/**
 * Checks that the movies of a page go from the highest to the lowest value.
 * @param values - One number per movie, in the page's order.
 * @param label - The order, for the output.
 * @param tolerance - How much a value may be above the one before it.
 */
function expectDescending(values, label, tolerance = 0) {
  assert.ok(values.length > 1, `${label}: not enough movies to see an order`);
  const firstWrong = values.findIndex((value, index) => index > 0 && value > values[index - 1] + tolerance);
  assert.equal(firstWrong, -1, `${label}: out of order in ${show(values)}`);
  pass(`${label} (${values.length} movies)`);
}

/**
 * Sends a request to the stack.
 * @param path - The path with its query string, e.g. "/api/catalog/explore?genre=35".
 * @param options - `user` (sends its session cookie), `method` and `body` (sent as JSON).
 * @returns The status, the parsed body (or its text) and the headers.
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
 * Registers one temporary user through the real sign-up (hashed password).
 * @param index - 0 for A, 1 for B.
 * @returns The user's session cookie.
 */
async function register(index) {
  const result = await request("/api/register", {
    method: "POST",
    body: { username: usernames[index], email: emails[index], password },
  });
  assert.equal(result.status, 201, `register ${usernames[index]}: ${show(result.data)}`);
  const cookie = result.headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .join("; ");
  assert.ok(cookie, "registration returned no session cookie");
  return { cookie };
}

/**
 * Runs SQL inside the postgres container; the credentials come from the
 * container's own environment, never from this script.
 * @param sql - The statements to run.
 */
function psql(sql) {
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
    { input: sql, encoding: "utf8" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`psql failed: ${result.stderr}`);
}

/**
 * Removes the temporary users (their lists and ratings go with them, Cascade)
 * and the fake movies and genres. Runs before the test too, because a run
 * stopped with Ctrl-C skips the cleanup. Order matters: a movie cannot be
 * deleted while a list entry or a rating points to it (Restrict).
 */
function cleanup() {
  const fakeTitles = `SELECT id FROM title WHERE "tmdbId" IN (${FAKE_MOVIES.map((movie) => movie.tmdbId).join(", ")})`;
  psql(`
    DELETE FROM "user" WHERE email IN (${emails.map((email) => `'${email}'`).join(", ")});
    DELETE FROM tracking WHERE "titleId" IN (${fakeTitles});
    DELETE FROM title_rating WHERE "titleId" IN (${fakeTitles});
    DELETE FROM title WHERE id IN (${fakeTitles});
    DELETE FROM genre WHERE "tmdbId" IN (${SPACE}, ${DRAMA});
  `);
}

/** Stores the fake movies and genres as local copies, as if users had added them before. */
function storeFakeMovies() {
  const titles = FAKE_MOVIES.map(
    ({ tmdbId, title, releaseDate }) => `(${tmdbId}, '${title}', ${releaseDate ? `DATE '${releaseDate}'` : "NULL"})`,
  );
  const links = FAKE_MOVIES.flatMap(({ tmdbId, genres }) => genres.map((genre) => `(${tmdbId}, ${genre})`));
  psql(`
    INSERT INTO title ("tmdbId", title, "releaseDate") VALUES ${titles.join(", ")};
    INSERT INTO genre ("tmdbId", name) VALUES (${SPACE}, 'Smoke Space'), (${DRAMA}, 'Smoke Drama');
    INSERT INTO title_genre ("titleId", "genreId")
    SELECT t.id, g.id FROM (VALUES ${links.join(", ")}) AS link (title, genre)
    JOIN title t ON t."tmdbId" = link.title JOIN genre g ON g."tmdbId" = link.genre;
  `);
}

/**
 * Puts stored movies in a list, straight in the database, to choose the date
 * of each last change.
 * @param index - The owner: 0 for A, 1 for B.
 * @param status - The list.
 * @param movies - The movies, the last changed first.
 * @param minutesApart - Time between two changes; 0 gives every movie the same date.
 */
function fillList(index, status, movies, minutesApart) {
  const entries = movies.map(({ tmdbId }, position) => `(${tmdbId}, ${position * minutesApart})`);
  psql(`
    INSERT INTO tracking ("userId", "titleId", status, "updatedAt")
    SELECT u.id, t.id, '${status}', now() - entry.age * interval '1 minute'
    FROM (VALUES ${entries.join(", ")}) AS entry (movie, age)
    JOIN title t ON t."tmdbId" = entry.movie
    JOIN "user" u ON u.username = '${usernames[index]}';
  `);
}

/**
 * The number of requests sent to TMDB so far: the sum of `tmdb_requests_total`
 * over every status, read from web's metrics inside the stack.
 * @returns The total; it grows only when the client really calls TMDB.
 */
function tmdbCalls() {
  const result = spawnSync(
    "docker",
    ["compose", "exec", "-T", "nginx", "curl", "-s", "http://web:3000/api/metrics"],
    { encoding: "utf8" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`metrics failed: ${result.stderr}`);
  return result.stdout
    .split("\n")
    .filter((line) => line.startsWith("tmdb_requests_total{"))
    .reduce((sum, line) => sum + Number(line.split(" ").at(-1)), 0);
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
 * The genre list: TMDB's movie genres, with Comedy, and only our two fields.
 * @param user - The logged-in user.
 */
async function checkGenres(user) {
  section("Genres");
  const genres = await request("/api/catalog/genres", { user });
  expectStatus(genres, 200, "GET /api/catalog/genres");
  assert.ok(genres.data.some((genre) => genre.id === COMEDY && genre.name === "Comedy"), "no Comedy");
  pass(`${genres.data.length} genres, Comedy is ${COMEDY}`);
  assert.ok(genres.data.every((genre) => Object.keys(genre).sort().join() === "id,name"), show(genres.data));
  pass("each genre has only id and name");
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
  expectEqual(first.headers.get("cache-control"), "no-store", "Cache-Control (the page has my data)");
  expectEveryMovie(
    first,
    (movie) => Object.keys(movie).sort().join() === MOVIE_FIELDS.join(),
    "every movie has exactly the contract's fields",
  );

  // `top` rather than `popular`: the popularity changes during the day, and a
  // movie could move from page 1 to page 2 between the two requests.
  const top = await explore("?sort=top");
  const topPage2 = await explore("?sort=top&page=2");
  expectStatus(topPage2, 200, "sort=top, page 2");
  expectEqual(topPage2.data.page, 2, "its page number");
  expectEqual(idsOf(top.data).filter((id) => idsOf(topPage2.data).includes(id)), [], "movies on both pages 1 and 2");

  const recent = await explore("?sort=recent");
  expectEveryMovie(recent, (movie) => movie.releaseDate !== null && movie.releaseDate <= today, "sort=recent: no movie released after today");
  expectDescending(recent.data.results.map((movie) => Date.parse(movie.releaseDate)), "sort=recent: newest first");
  expectDescending(top.data.results.map((movie) => movie.voteAverage), "sort=top: highest rating first", RATING_LAG);

  expectEveryMovie(await explore(`?genre=${COMEDY}`), (movie) => movie.genreIds.includes(COMEDY), `genre=${COMEDY}: every movie has genre ${COMEDY}`);
  expectEveryMovie(await explore("?year=1994"), (movie) => movie.releaseDate?.startsWith("1994"), "year=1994: every movie is from 1994");
  expectEveryMovie(await explore("?minRating=8"), (movie) => movie.voteAverage >= 8 - RATING_LAG, "minRating=8: every TMDB rating is 8 or more");
  expectEveryMovie(
    await explore(`?genre=${COMEDY}&year=2019&minRating=7&sort=top&page=1`),
    (movie) => movie.genreIds.includes(COMEDY) && movie.releaseDate?.startsWith("2019") && movie.voteAverage >= 7 - RATING_LAG,
    "genre + year + minRating + sort + page in one request: every movie is a 2019 comedy rated 7 or more",
  );

  const nothing = await explore("?minRating=10&sort=top");
  expectStatus(nothing, 200, "filters that match no movie");
  expectEqual(nothing.data.results, [], "its movies");

  expectInvalid(await explore("?sort=oldest&minRating=11&page=501"), ["minRating", "page", "sort"], "sort=oldest, minRating=11, page=501");
  expectInvalid(await explore("?year=1800"), ["year"], "year=1800");
  expectInvalid(await explore("?genre=abc"), ["genre"], "genre=abc");
  expectInvalid(await explore("?genre=&sort="), ["genre", "sort"], "empty genre and sort");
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

  const filtered = await search("?q=batman&genre=abc&sort=oldest");
  expectStatus(filtered, 200, "filters are not read by a search, even invalid ones");
  expectEqual(idsOf(filtered.data), idsOf(page1.data), "the same movies as without them");

  const none = await search(`?q=${nonce}`);
  expectStatus(none, 200, "a text no movie has");
  expectEqual([none.data.results, none.data.totalResults], [[], 0], "its movies and total");

  expectEqual(idsOf((await search("?q=BATMAN")).data), idsOf(page1.data), "BATMAN finds the same movies as batman");
  // Lower case changes "İ" into two characters that TMDB does not match.
  const turkish = await search(`?q=${encodeURIComponent("İstanbul")}`);
  expectStatus(turkish, 200, "q=İstanbul");
  assert.ok(turkish.data.totalResults > 0, "İstanbul found no movie");
  pass("İstanbul finds movies");

  // Text that could break a URL, a query or a parser on the way to TMDB.
  for (const text of ["amélie", "千と千尋", "🎬", "50%", "a&page=9", "' OR 1=1 --"]) {
    const odd = await search(`?q=${encodeURIComponent(text)}`);
    expectStatus(odd, 200, `q=${show(text)}`);
  }

  expectInvalid(await search(""), ["q"], "no q");
  expectInvalid(await search("?q=%20%20%20"), ["q"], "q with only spaces");
  expectInvalid(await search(`?q=${"a".repeat(101)}`), ["q"], "q of 101 characters");
  expectInvalid(await search("?q=%00"), ["q"], "q with the null character");
  expectInvalid(await search("?q=dune&page=501"), ["page"], "page=501");
}

/**
 * My list and my rating on the results: A watches and rates Inception. Both
 * users get the same cached TMDB page, and only A sees A's data on it.
 * @param a - The user who watches and rates.
 * @param b - The user who did nothing.
 */
async function checkMyData(a, b) {
  section("My data on the results");
  const searchInception = (user) => request("/api/catalog/search?q=inception", { user });
  const inceptionIn = (result) => {
    const movie = result.data.results.find((candidate) => candidate.tmdbId === INCEPTION);
    assert.ok(movie, "Inception is not in the results");
    return [movie.myStatus, movie.myRating];
  };

  const before = await searchInception(a);
  expectStatus(before, 200, "q=inception, before any list");
  expectEqual(inceptionIn(before), [null, null], "A's myStatus and myRating");

  const added = await request("/api/me/lists/watched/movies", { user: a, method: "POST", body: { tmdbId: INCEPTION } });
  expectStatus(added, 201, "A adds Inception to watched");
  const rated = await request(`/api/me/movies/${INCEPTION}/rating`, { user: a, method: "PUT", body: { value: 4 } });
  expectStatus(rated, 200, "A rates it 4");

  const after = await searchInception(a);
  expectEqual(inceptionIn(after), ["watched", 4], "A's myStatus and myRating, at once (the cache has no personal data)");
  const others = after.data.results.filter((movie) => movie.tmdbId !== INCEPTION);
  assert.ok(others.every((movie) => movie.myStatus === null && movie.myRating === null), show(others));
  pass(`the other ${others.length} results have no list and no rating`);
  expectEqual(inceptionIn(await searchInception(b)), [null, null], "B's myStatus and myRating on the same cached page");

  // Explore too: Inception is among the best rated movies of 2010.
  const explored = await request("/api/catalog/explore?year=2010&sort=top", { user: a });
  expectStatus(explored, 200, "explore year=2010, sort=top");
  expectEqual(inceptionIn(explored), ["watched", 4], "A's myStatus and myRating on Explore");
}

/**
 * The cache, through the TMDB metrics: a page asked again, also by another
 * user or in capitals, does not reach TMDB.
 * @param a - The user who asks first.
 * @param b - The user who asks for the same page.
 */
async function checkCache(a, b) {
  section("Cache (TMDB metrics)");
  const path = `/api/catalog/explore?genre=${COMEDY}&year=2001&sort=top`;
  await request("/api/catalog/genres", { user: a });
  expectStatus(await request(path, { user: a }), 200, "a page, asked by A");
  const before = tmdbCalls();
  expectStatus(await request(path, { user: b }), 200, "the same page, asked by B");
  await request("/api/catalog/genres", { user: b });
  expectEqual(tmdbCalls() - before, 0, "TMDB calls for the same page and the genres asked again");

  // The nonce makes the text new in each run, so it is never cached before.
  const searchText = (text) => request(`/api/catalog/search?q=${encodeURIComponent(text)}`, { user: a });
  await searchText(`dune ${nonce}`);
  const afterSearch = tmdbCalls();
  expectStatus(await searchText(`DUNE ${nonce.toUpperCase()}`), 200, "the same search in capitals");
  expectEqual(tmdbCalls() - afterSearch, 0, "TMDB calls for the same search in capitals");
}

/**
 * Requests at the same moment: one page asked by many at once, then many pages
 * at once. Every answer is a success.
 * @param a - One of the users who ask.
 * @param b - The other one.
 */
async function checkConcurrency(a, b) {
  section("Requests at the same moment");
  const explore = (query, index) => request(`/api/catalog/explore?${query}`, { user: index % 2 === 0 ? a : b });
  const allOk = Array(CROWD).fill(200);

  // A page nobody asked for yet, or one that left the cache: a random year.
  const year = 1950 + (randomBytes(1)[0] % 70);
  const before = tmdbCalls();
  const same = await Promise.all(Array.from({ length: CROWD }, (_, index) => explore(`year=${year}`, index)));
  expectEqual(same.map((result) => result.status), allOk, `${CROWD} requests for the same page`);
  const lists = new Set(same.map((result) => idsOf(result.data).join()));
  expectEqual(lists.size, 1, "different answers among them");
  info(`${tmdbCalls() - before} TMDB calls for these ${CROWD} requests`);

  const pages = await Promise.all(Array.from({ length: CROWD }, (_, index) => explore(`year=${year}&page=${index + 1}`, index)));
  expectEqual(pages.map((result) => result.status), allOk, `${CROWD} different pages`);
  expectEqual(pages.map((result) => result.data.page), Array.from({ length: CROWD }, (_, index) => index + 1), "each answer has its own page");
}

/**
 * Search inside my lists (#219): text, genre, sort and page, alone and
 * combined, on lists whose content is known, so every answer is exact.
 * @param a - The owner of the lists.
 * @param b - Another user, with movies that match the same searches.
 */
async function checkMyLists(a, b) {
  section("Search in my lists");
  const before = tmdbCalls();
  const list = (status, params) =>
    request(`/api/me/lists/${status}?${new URLSearchParams(params)}`, { user: a });
  const expectMovies = async (params, expected, label) => {
    const result = await list("watched", params);
    assert.equal(result.status, 200, `${label}: got ${result.status} ${show(result.data)}`);
    assert.deepEqual(idsOf(result.data), expected, label);
    assert.equal(result.data.totalResults, expected.length, `${label}: totalResults`);
    pass(`${label} (${expected.length})`);
  };

  await expectMovies({}, [DUNE, DUNE_TWO, ECOLE, WOLF, WOLVES, A_B, AXB], "no parameters: the whole list, last change first");
  await expectMovies({ q: "dUnE" }, [DUNE, DUNE_TWO], "q=dUnE: capitals do not matter; not A's dropped list, not B's list");
  await expectMovies({ q: "école" }, [ECOLE], "q=école: capitals with accents");
  await expectMovies({ q: "100%" }, [WOLF], 'q=100%: the sign %, not "anything"');
  await expectMovies({ q: "a_b" }, [A_B], 'q=a_b: the sign _, not "any letter"');
  await expectMovies({ q: "\\" }, [], "q=\\: no movie, no error");
  await expectMovies({ q: "' OR 1=1 --" }, [], "q=' OR 1=1 --: no movie, no SQL injection");

  await expectMovies({ genre: SPACE }, [DUNE, DUNE_TWO], "genre: only movies that have it");
  await expectMovies({ genre: NO_SUCH_GENRE }, [], "a genre no movie has: an empty list, not an error");

  await expectMovies({ sort: "name" }, [WOLF, WOLVES, A_B, AXB, DUNE, DUNE_TWO, ECOLE], "sort=name: A to Z, capitals do not matter");
  await expectMovies({ sort: "release" }, [DUNE_TWO, DUNE, WOLF, AXB, A_B, WOLVES, ECOLE], "sort=release: newest first, no date last");
  await expectMovies({ sort: "updated" }, [DUNE, DUNE_TWO, ECOLE, WOLF, WOLVES, A_B, AXB], "sort=updated: the default order");

  await expectMovies(
    { q: "dune", genre: SPACE, sort: "release", page: 1 },
    [DUNE_TWO, DUNE],
    "text + genre + sort + page in one request",
  );
  await expectMovies({ q: "dune", genre: DRAMA }, [DUNE_TWO], "text + genre: movies that match both");

  for (const sort of ["updated", "name", "release"]) {
    const pages = [
      await list("to_be_watched", { q: "twin", genre: DRAMA, sort }),
      await list("to_be_watched", { q: "twin", genre: DRAMA, sort, page: 2 }),
    ];
    assert.deepEqual(pages.map((page) => page.data.results?.length), [20, 5], `sort=${sort}: page sizes`);
    assert.deepEqual(pages.map((page) => [page.data.totalPages, page.data.totalResults]), [[2, 25], [2, 25]]);
    assert.equal(new Set(pages.flatMap((page) => idsOf(page.data))).size, TWINS.length, `sort=${sort}: repeated movies`);
    pass(`sort=${sort}: 25 identical movies on 2 pages, none repeated or missing`);
  }
  const past = await list("watched", { q: "dune", page: 2 });
  expectStatus(past, 200, "a page after the last one of a search");
  expectEqual([past.data.results, past.data.totalResults], [[], 2], "its movies and total");

  const rateDune = (user, value) =>
    request(`/api/me/movies/${DUNE}/rating`, { user, method: "PUT", body: { value } });
  expectStatus(await rateDune(a, 5), 200, "A rates Dune 5");
  expectStatus(await rateDune(b, 1), 200, "B rates Dune 1");
  const rated = await list("watched", { q: "dune" });
  expectEqual(rated.data.results.map((movie) => movie.myRating), [5, null], "A's ratings on A's search");

  expectInvalid(
    await list("favorites", { q: " ", genre: "abc", sort: "oldest", page: 0 }),
    ["genre", "page", "q", "sort", "status"],
    "unknown list and every parameter wrong",
  );
  expectInvalid(await list("watched", { q: "\u0000" }), ["q"], "q with the null character");
  expectInvalid(await list("watched", { q: "a".repeat(101) }), ["q"], "q of 101 characters");
  expectStatus(await request("/api/me/lists/watched?q=dune"), 401, "a search without a session");
  const overridden = await list("watched", { q: "dune", status: "dropped" });
  expectEqual(idsOf(overridden.data), [DUNE, DUNE_TWO], "?status= cannot replace the list of the path");

  const crowd = await Promise.all(Array.from({ length: CROWD }, () => list("watched", { q: "dune", sort: "name" })));
  expectEqual(crowd.map((result) => result.status), Array(CROWD).fill(200), `${CROWD} searches at the same moment`);
  expectEqual(tmdbCalls() - before, 0, "TMDB calls for all of this (lists never call TMDB)");
}

/** Runs every check in order, with two fresh users. */
async function run() {
  section("Setup");
  cleanup();
  const a = await register(0);
  const b = await register(1);
  storeFakeMovies();
  fillList(0, "watched", WATCHED, 1);
  fillList(0, "dropped", [DUNE_DROPPED], 1);
  fillList(0, "to_be_watched", TWINS, 0);
  fillList(1, "watched", [DUNE_OF_B, WATCHED[0]], 1);
  pass("two temporary users, fake movies stored in their lists");

  await checkNoSession();
  await checkGenres(a);
  await checkExplore(a);
  await checkSearch(a);
  await checkMyLists(a, b);
  await checkMyData(a, b);
  await checkCache(a, b);
  await checkConcurrency(a, b);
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
