// Unit tests of the search inside one list (#219): the filter and the order
// sent to Prisma. What Postgres does with them (capitals, accents, pages) is
// checked by the smoke test (catalog-api.mjs, checkMyLists).
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { escapePattern, listOrder, listWhere } from "../src/lib/api/list-search";

const USER = "11111111-1111-4111-8111-111111111111";

test("an empty search is the whole list of that user", () => {
  const wholeList = { userId: USER, status: "watched", title: {} };
  assert.deepEqual(listWhere(USER, "watched"), wholeList);
  assert.deepEqual(listWhere(USER, "watched", {}), wholeList);
});

test("text and genre combine, always inside the user's list", () => {
  assert.deepEqual(listWhere(USER, "dropped", { q: "dune", genre: 878 }), {
    userId: USER,
    status: "dropped",
    title: {
      title: { contains: "dune", mode: "insensitive" },
      genres: { some: { genre: { tmdbId: 878 } } },
    },
  });
});

test("text alone and genre alone add only their own filter", () => {
  assert.deepEqual(Object.keys(listWhere(USER, "watched", { q: "dune" }).title ?? {}), ["title"]);
  assert.deepEqual(Object.keys(listWhere(USER, "watched", { genre: 878 }).title ?? {}), ["genres"]);
});

test("the special characters of a SQL pattern are escaped", () => {
  assert.equal(escapePattern("100%"), "100\\%");
  assert.equal(escapePattern("a_b"), "a\\_b");
  assert.equal(escapePattern("back\\slash"), "back\\\\slash");
  assert.equal(escapePattern("%_%"), "\\%\\_\\%");
  assert.equal(escapePattern("amélie 🎬"), "amélie 🎬");
});

test("the filter uses the escaped text", () => {
  assert.deepEqual(listWhere(USER, "watched", { q: "100%" }).title, {
    title: { contains: "100\\%", mode: "insensitive" },
  });
});

test("last change first is the default order", () => {
  assert.deepEqual(listOrder(), [{ updatedAt: "desc" }, { id: "desc" }]);
  assert.deepEqual(listOrder("updated"), listOrder());
});

test("name is A to Z; release is newest first, no date last", () => {
  assert.deepEqual(listOrder("name")[0], { title: { title: "asc" } });
  assert.deepEqual(listOrder("release")[0], { title: { releaseDate: { sort: "desc", nulls: "last" } } });
});

test("every order ends with the row id, so pages never repeat a movie", () => {
  for (const sort of ["updated", "name", "release"] as const) {
    assert.deepEqual(listOrder(sort).at(-1), { id: "desc" }, sort);
  }
});
