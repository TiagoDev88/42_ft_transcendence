import { listStatusSchema } from "@juno/shared";
import { RATE_LIMIT } from "./rate-limit";

// The OpenAPI 3.1 document of the Public API (#49, auth D-3). It is served as
// JSON at /api/docs/openapi.json and shown by the Swagger UI page at /api/docs.
// It describes docs/api/public_api_routes.md, the source of truth: change both
// together. test/openapi.test.ts fails if a route, a method or a status of the
// contract is missing here, or if a route here has no route file.
//
// A TypeScript object, not a .json file, so the header sets below are written
// once (OpenAPI cannot $ref a whole map of headers) and the list names and the
// limit come from the code instead of being copied.

/** The header that carries the key (API_KEY_HEADER; the test checks they match). */
const KEY_HEADER = "x-api-key";

const ref = (path: string) => ({ $ref: `#/components/${path}` });

// Every answer to a valid key carries the rate limit headers (#46), the
// route's own answer included; every answer has Cache-Control: no-store.
const headersAfterKey = {
  "Cache-Control": ref("headers/CacheControl"),
  "X-RateLimit-Limit": ref("headers/XRateLimitLimit"),
  "X-RateLimit-Remaining": ref("headers/XRateLimitRemaining"),
  "X-RateLimit-Reset": ref("headers/XRateLimitReset"),
};

/** An error answer: the D-2 body with one example. */
function errorResponse(description: string, field: string, message: string) {
  return {
    description,
    headers: headersAfterKey,
    content: {
      "application/json": {
        schema: ref("schemas/ApiErrors"),
        example: { errors: { [field]: message } },
      },
    },
  };
}

/** A success answer with a JSON body. */
function jsonResponse(description: string, schema: string, example?: unknown) {
  return {
    description,
    headers: headersAfterKey,
    content: {
      "application/json": {
        schema: ref(`schemas/${schema}`),
        ...(example === undefined ? {} : { example }),
      },
    },
  };
}

const noContent = { description: "Done. No body.", headers: headersAfterKey };

const listItemExample = {
  tmdbId: 27205,
  title: "Inception",
  posterPath: "/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg",
  backdropPath: "/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg",
  releaseDate: "2010-07-15",
  genreIds: [28, 878, 80],
  runtimeMinutes: 148,
  status: "watching",
  watchedAt: null,
  updatedAt: "2026-12-07T14:03:00.000Z",
  myRating: 4,
};

const movieExample = {
  tmdbId: 27205,
  title: "Inception",
  originalTitle: "Inception",
  posterPath: "/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg",
  backdropPath: "/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg",
  releaseDate: "2010-07-15",
  voteAverage: 8.373,
  overview: "Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets...",
  runtimeMinutes: 148,
  genres: [
    { id: 28, name: "Action" },
    { id: 878, name: "Science Fiction" },
    { id: 80, name: "Crime" },
  ],
  directors: ["Christopher Nolan"],
  cast: [{ name: "Leonardo DiCaprio", character: "Dom Cobb", profilePath: "/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg" }],
  junoRating: { average: 4.2, count: 12 },
  myStatus: "watching",
  myRating: null,
};

const nullable = (schema: object, description: string) => ({
  description,
  oneOf: [schema, { type: "null" }],
});

const description = `Read and change **your own** JUNO lists and ratings from your own tools (a script, \`curl\`, another app), with an API key instead of the website's session.

## Get a key

1. Log in to JUNO and open the [API keys page](/settings/api-keys).
2. Create a key and copy it: it starts with \`juno_\` and is **shown only once**. JUNO keeps only its hash.
3. Revoke it on the same page when you no longer need it. At most 5 keys per user.

## Send the key

Every request sends the full key in the \`${KEY_HEADER}\` header. A session cookie is ignored: only the key counts. Without a valid key the answer is **401** and nothing is read or written. On this page, click **Authorize** and paste your key to try the routes.

\`\`\`bash
curl --cacert juno.pem -H "${KEY_HEADER}: $JUNO_API_KEY" https://localhost:8443/api/lists/watching
\`\`\`

## Rules

- **The data is always the key owner's.** No user id appears in a URL, a query string or a body; a \`userId\` sent in a body is ignored.
- **Movies are identified by their TMDB id, lists by their status** (${listStatusSchema.options.map((s) => `\`${s}\``).join(", ")}).
- **A movie is in one list at most.** Adding it to another list moves it: **201** when it was in none of your lists, **200** when it was moved or was already there.
- **Only a movie in \`watching\`, \`watched\` or \`dropped\` can be rated.** Removing a movie, or moving it to \`to_be_watched\`, also removes your rating.
- **Writes send JSON** (\`Content-Type: application/json\`), or the answer is **415**.
- **Every response has \`Cache-Control: no-store\`**, errors included.

## Rate limit

**${RATE_LIMIT} requests per minute per user**, shared by all of your keys. The minute starts with your first request; refused requests do not count. Every answer to a valid key carries \`X-RateLimit-Limit\`, \`X-RateLimit-Remaining\` and \`X-RateLimit-Reset\`. Over the limit the answer is **429** with a \`Retry-After\` header (seconds until the minute ends).

## Errors

Every error has the same body: \`{ "errors": { "<field>": "<message>" } }\`, with \`"_"\` for an error that belongs to no field. Errors never show how the server works inside (no stack trace, database message, TMDB URL or key).

| Code | When |
|---|---|
| 400 | Invalid \`status\`, \`page\`, \`tmdbId\` or \`value\`, or a body that is not JSON |
| 401 | No key, or a wrong or revoked key |
| 404 | The movie does not exist on TMDB; or it is not in that list; or there is no rating to remove |
| 409 | Rating a movie that is in \`to_be_watched\` or in none of your lists |
| 415 | A write without \`Content-Type: application/json\` |
| 429 | More than ${RATE_LIMIT} requests this minute |
| 502 | TMDB failed |
| 503 | Too many requests to TMDB, or the database stayed busy |
| 500 | A bug on our side |`;

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "JUNO Public API",
    version: "1.0.0",
    description,
  },
  security: [{ ApiKey: [] }],
  tags: [
    { name: "Lists", description: "My four lists. Our database only: they keep working when TMDB is down." },
    { name: "Movies", description: "A movie's details (from TMDB) and my rating of it." },
  ],
  paths: {
    "/api/lists": {
      get: {
        tags: ["Lists"],
        operationId: "getAllLists",
        summary: "Every movie of my four lists",
        description:
          "Every movie of each list (not paginated), grouped by status, last change first. The four keys are always present; an empty list is `[]`.",
        responses: {
          200: jsonResponse("My four lists.", "AllLists", {
            lists: { to_be_watched: [], watching: [listItemExample], watched: [], dropped: [] },
          }),
          401: ref("responses/Unauthorized"),
          429: ref("responses/TooManyRequests"),
          500: ref("responses/ServerError"),
        },
      },
    },
    "/api/lists/{status}": {
      get: {
        tags: ["Lists"],
        operationId: "getList",
        summary: "One of my lists, 20 movies per page",
        description:
          'Last change first. An empty list is 200 with `"results": []` and `"totalPages": 0`; a page after the last one is 200 with `"results": []`. A wrong `status` and a wrong `page` in the same request give both errors.',
        parameters: [ref("parameters/Status"), ref("parameters/Page")],
        responses: {
          200: jsonResponse("One page of the list.", "ListItemPage", {
            page: 1,
            totalPages: 1,
            totalResults: 1,
            results: [listItemExample],
          }),
          400: ref("responses/BadRequest"),
          401: ref("responses/Unauthorized"),
          429: ref("responses/TooManyRequests"),
          500: ref("responses/ServerError"),
        },
      },
    },
    "/api/movies/{tmdbId}": {
      get: {
        tags: ["Movies"],
        operationId: "getMovie",
        summary: "A movie, with my status and my rating",
        description:
          "The same data as the website's movie page, live from TMDB, with `myStatus` and `myRating` of the key's owner.",
        parameters: [ref("parameters/TmdbId")],
        responses: {
          200: jsonResponse("The movie.", "MovieDetails", movieExample),
          400: ref("responses/BadRequest"),
          401: ref("responses/Unauthorized"),
          404: ref("responses/MovieNotFound"),
          429: ref("responses/TooManyRequests"),
          500: ref("responses/ServerError"),
          502: ref("responses/CatalogUnavailable"),
          503: ref("responses/TmdbBusy"),
        },
      },
    },
    "/api/lists/{status}/movies": {
      post: {
        tags: ["Lists"],
        operationId: "addToList",
        summary: "Put a movie in one of my lists, or move it there",
        description:
          "A movie is in one list at most: if it is in another list, it is **moved** (no 409). Moving to `watched` sets `watchedAt`; moving to `to_be_watched` also removes my rating. Adding or moving tells my friends in their live feed. TMDB is only asked the first time a movie is stored in JUNO.",
        parameters: [ref("parameters/Status")],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: ref("schemas/AddToListRequest"), example: { tmdbId: 27205 } },
          },
        },
        responses: {
          200: jsonResponse(
            "The movie was **moved** from another of my lists, or was already in this one (nothing changed).",
            "ListItem",
          ),
          201: jsonResponse("The movie was in **none** of my lists and is now in this one.", "ListItem", listItemExample),
          400: ref("responses/BadRequest"),
          401: ref("responses/Unauthorized"),
          404: ref("responses/MovieNotFound"),
          415: ref("responses/UnsupportedMediaType"),
          429: ref("responses/TooManyRequests"),
          500: ref("responses/ServerError"),
          502: ref("responses/CatalogUnavailable"),
          503: ref("responses/ServiceUnavailable"),
        },
      },
    },
    "/api/lists/{status}/movies/{tmdbId}": {
      delete: {
        tags: ["Lists"],
        operationId: "removeFromList",
        summary: "Remove a movie from one of my lists, and my rating of it",
        description:
          "Through the wrong list (the movie is in `watching`, the path says `watched`) the answer is 404 and **nothing is removed**. Our database only, so it works when TMDB is down.",
        parameters: [ref("parameters/Status"), ref("parameters/TmdbId")],
        responses: {
          204: noContent,
          400: ref("responses/BadRequest"),
          401: ref("responses/Unauthorized"),
          404: errorResponse("The movie is not in this list of mine.", "tmdbId", "Movie not in this list"),
          429: ref("responses/TooManyRequests"),
          500: ref("responses/ServerError"),
          503: ref("responses/DatabaseBusy"),
        },
      },
    },
    "/api/movies/{tmdbId}/rating": {
      put: {
        tags: ["Movies"],
        operationId: "rateMovie",
        summary: "Set or change my rating of a movie",
        description:
          "Only a movie in my `watching`, `watched` or `dropped` list can be rated; in `to_be_watched` or in none of my lists the answer is 409. Tells my friends in their live feed.",
        parameters: [ref("parameters/TmdbId")],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: ref("schemas/RateMovieRequest"), example: { value: 4 } },
          },
        },
        responses: {
          200: jsonResponse("My rating, as saved.", "MyRating", { tmdbId: 27205, value: 4 }),
          400: ref("responses/BadRequest"),
          401: ref("responses/Unauthorized"),
          409: errorResponse(
            "The movie is in `to_be_watched` or in none of my lists.",
            "tmdbId",
            "Rate a movie after watching it",
          ),
          415: ref("responses/UnsupportedMediaType"),
          429: ref("responses/TooManyRequests"),
          500: ref("responses/ServerError"),
          503: ref("responses/DatabaseBusy"),
        },
      },
      delete: {
        tags: ["Movies"],
        operationId: "removeRating",
        summary: "Remove my rating of a movie",
        description: "The movie stays in its list.",
        parameters: [ref("parameters/TmdbId")],
        responses: {
          204: noContent,
          400: ref("responses/BadRequest"),
          401: ref("responses/Unauthorized"),
          404: errorResponse("I have no rating of this movie.", "tmdbId", "No rating to remove"),
          429: ref("responses/TooManyRequests"),
          500: ref("responses/ServerError"),
          503: ref("responses/DatabaseBusy"),
        },
      },
    },
  },
  components: {
    securitySchemes: {
      ApiKey: {
        type: "apiKey",
        in: "header",
        name: KEY_HEADER,
        description: "Your full key (`juno_…`), from the [API keys page](/settings/api-keys).",
      },
    },
    parameters: {
      Status: {
        name: "status",
        in: "path",
        required: true,
        description: 'Which list (exact, lowercase). Otherwise 400 `{ "errors": { "status": "Unknown list" } }`.',
        schema: ref("schemas/ListStatus"),
      },
      TmdbId: {
        name: "tmdbId",
        in: "path",
        required: true,
        description:
          'The movie\'s TMDB id: digits only, from 1 to 2147483647. Otherwise 400 `{ "errors": { "tmdbId": "Invalid TMDB id" } }`, before any query or TMDB call.',
        schema: { type: "integer", format: "int32", minimum: 1, maximum: 2147483647 },
        example: 27205,
      },
      Page: {
        name: "page",
        in: "query",
        required: false,
        description:
          'A whole number from 1 to 1000. Otherwise 400 `{ "errors": { "page": "Must be a whole number from 1" } }`.',
        schema: { type: "integer", minimum: 1, maximum: 1000, default: 1 },
      },
    },
    headers: {
      CacheControl: {
        description: "Always `no-store`: the answer depends on whose key it is.",
        schema: { type: "string", const: "no-store" },
      },
      XRateLimitLimit: {
        description: `Requests allowed per minute (${RATE_LIMIT}).`,
        schema: { type: "integer", example: RATE_LIMIT },
      },
      XRateLimitRemaining: {
        description: "Requests left this minute, for all of my keys together.",
        schema: { type: "integer", example: RATE_LIMIT - 1 },
      },
      XRateLimitReset: {
        description: "When this minute ends, in Unix time (seconds).",
        schema: { type: "integer", example: 1797000060 },
      },
      RetryAfter: {
        description: "Seconds until the minute ends (at least 1).",
        schema: { type: "integer", minimum: 1, example: 23 },
      },
    },
    responses: {
      BadRequest: {
        description: "A field is wrong (every wrong field is listed), or the body is not JSON.",
        headers: headersAfterKey,
        content: {
          "application/json": {
            schema: ref("schemas/ApiErrors"),
            examples: {
              status: { summary: "Unknown list", value: { errors: { status: "Unknown list" } } },
              page: { summary: "Wrong page", value: { errors: { page: "Must be a whole number from 1" } } },
              tmdbId: { summary: "Wrong TMDB id", value: { errors: { tmdbId: "Invalid TMDB id" } } },
              value: { summary: "Wrong rating", value: { errors: { value: "Must be a whole number from 1 to 5" } } },
              json: { summary: "Body is not JSON", value: { errors: { _: "Invalid JSON" } } },
            },
          },
        },
      },
      // 401 comes before the rate limit: no X-RateLimit-* headers.
      Unauthorized: {
        description:
          "No key, or a wrong or revoked key (both get the same answer). Nothing is read or written.",
        headers: { "Cache-Control": ref("headers/CacheControl") },
        content: {
          "application/json": {
            schema: ref("schemas/ApiErrors"),
            examples: {
              missing: { summary: "No key", value: { errors: { _: `Send your API key in the ${KEY_HEADER} header` } } },
              invalid: { summary: "Wrong or revoked key", value: { errors: { _: "Invalid API key" } } },
            },
          },
        },
      },
      MovieNotFound: errorResponse("The movie does not exist on TMDB.", "tmdbId", "Movie not found"),
      UnsupportedMediaType: errorResponse(
        "The request has no `Content-Type: application/json`.",
        "_",
        "Unsupported media type",
      ),
      TooManyRequests: {
        description: `The key's owner made ${RATE_LIMIT} requests this minute, with this key or any other of their keys. The route does not run.`,
        headers: { ...headersAfterKey, "Retry-After": ref("headers/RetryAfter") },
        content: {
          "application/json": {
            schema: ref("schemas/ApiErrors"),
            example: {
              errors: { _: `Too many requests: the limit is ${RATE_LIMIT} per minute. Try again in 23 seconds.` },
            },
          },
        },
      },
      CatalogUnavailable: errorResponse("TMDB failed. Try again.", "_", "Catalog unavailable, try again"),
      TmdbBusy: errorResponse("Too many requests to TMDB. Try again later.", "_", "Too many requests, try again later"),
      ServiceUnavailable: errorResponse(
        "Too many requests to TMDB, or the database stayed busy. Try again later.",
        "_",
        "Too many requests, try again later",
      ),
      DatabaseBusy: errorResponse("The database stayed busy. Try again later.", "_", "Too many requests, try again later"),
      ServerError: errorResponse("A bug on our side. The body has no detail.", "_", "Something went wrong"),
    },
    schemas: {
      ApiErrors: {
        type: "object",
        description: "Every error. The key is the field to blame, or `_` when no field is to blame.",
        required: ["errors"],
        properties: {
          errors: { type: "object", additionalProperties: { type: "string" } },
        },
      },
      ListStatus: { type: "string", enum: listStatusSchema.options },
      RatingValue: { type: "integer", description: "Whole stars.", minimum: 1, maximum: 5 },
      ListItem: {
        type: "object",
        description:
          "A movie in one of my lists. Every field is always present (`null` when there is no value). Images are paths, not URLs.",
        required: Object.keys(listItemExample),
        properties: {
          tmdbId: { type: "integer" },
          title: { type: "string" },
          posterPath: { type: ["string", "null"] },
          backdropPath: { type: ["string", "null"] },
          releaseDate: { type: ["string", "null"], format: "date" },
          genreIds: { type: "array", items: { type: "integer" } },
          runtimeMinutes: { type: ["integer", "null"] },
          status: ref("schemas/ListStatus"),
          watchedAt: {
            type: ["string", "null"],
            format: "date-time",
            description: "Last time the movie was marked as watched; `null` if never.",
          },
          updatedAt: { type: "string", format: "date-time" },
          myRating: nullable(ref("schemas/RatingValue"), "My rating; `null` when I have not rated the movie."),
        },
      },
      AllLists: {
        type: "object",
        required: ["lists"],
        properties: {
          lists: {
            type: "object",
            description: "The four keys are always present; an empty list is `[]`.",
            required: listStatusSchema.options,
            additionalProperties: false,
            properties: Object.fromEntries(
              listStatusSchema.options.map((status) => [status, { type: "array", items: ref("schemas/ListItem") }]),
            ),
          },
        },
      },
      ListItemPage: {
        type: "object",
        description: "One page of a list (`Paginated<ListItem>`), 20 movies per page.",
        required: ["page", "totalPages", "totalResults", "results"],
        properties: {
          page: { type: "integer" },
          totalPages: { type: "integer" },
          totalResults: { type: "integer" },
          results: { type: "array", items: ref("schemas/ListItem") },
        },
      },
      Genre: {
        type: "object",
        required: ["id", "name"],
        properties: {
          id: { type: "integer", description: "TMDB's genre id." },
          name: { type: "string" },
        },
      },
      CastMember: {
        type: "object",
        required: ["name", "character", "profilePath"],
        properties: {
          name: { type: "string" },
          character: { type: ["string", "null"] },
          profilePath: { type: ["string", "null"] },
        },
      },
      JunoRating: {
        type: "object",
        description: "The average of JUNO users' ratings (1 to 5) and how many there are.",
        required: ["average", "count"],
        properties: {
          average: { type: "number" },
          count: { type: "integer" },
        },
      },
      MovieDetails: {
        type: "object",
        description: "Exactly as the website's movie page (`GET /api/catalog/movies/{tmdbId}`).",
        required: Object.keys(movieExample),
        properties: {
          tmdbId: { type: "integer" },
          title: { type: "string" },
          originalTitle: {
            type: "string",
            description: "The title in the original language; often the same as `title`.",
          },
          posterPath: { type: ["string", "null"] },
          backdropPath: { type: ["string", "null"] },
          releaseDate: { type: ["string", "null"], format: "date" },
          voteAverage: { type: ["number", "null"], description: "TMDB's rating (0 to 10), live from TMDB." },
          overview: { type: ["string", "null"] },
          runtimeMinutes: { type: ["integer", "null"] },
          genres: { type: "array", items: ref("schemas/Genre") },
          directors: {
            type: "array",
            items: { type: "string" },
            description: "Usually one name; empty when TMDB has none.",
          },
          cast: { type: "array", maxItems: 10, items: ref("schemas/CastMember"), description: "The first actors." },
          junoRating: nullable(ref("schemas/JunoRating"), "`null` when no JUNO user has rated the movie yet."),
          myStatus: nullable(ref("schemas/ListStatus"), "`null` when the movie is in none of my lists."),
          myRating: nullable(ref("schemas/RatingValue"), "`null` when I have not rated the movie."),
        },
      },
      AddToListRequest: {
        type: "object",
        required: ["tmdbId"],
        properties: {
          tmdbId: {
            type: "integer",
            format: "int32",
            minimum: 1,
            maximum: 2147483647,
            description:
              'A JSON **number** (`27205`, not `"27205"`). Otherwise 400 `{ "errors": { "tmdbId": "Invalid TMDB id" } }`.',
          },
        },
      },
      RateMovieRequest: {
        type: "object",
        required: ["value"],
        properties: {
          value: ref("schemas/RatingValue"),
        },
      },
      MyRating: {
        type: "object",
        required: ["tmdbId", "value"],
        properties: {
          tmdbId: { type: "integer" },
          value: ref("schemas/RatingValue"),
        },
      },
    },
  },
};
