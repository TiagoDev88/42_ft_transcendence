// The query string of a request as a plain object, to validate it with a Zod
// schema (#218): `?q=dune&page=2` → `{ q: "dune", page: "2" }`. Every value
// stays text; the schemas convert the numbers. A repeated parameter keeps its
// last value.

/**
 * Reads the query string of a request.
 * @param request - The incoming request.
 * @returns Each parameter's name and text value.
 */
export function queryParams(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams);
}
