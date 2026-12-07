# Protecting pages and routes

> Issue: #39 · Owner: Tiago (Identity & Security)

How to make a page or a route handler require an account. Read this before you add a page under `src/app/(app)/` or a route under `src/app/api/`.

## How it works

Two layers, both in `apps/web`:

| Layer | File | Checks | Without a session |
|---|---|---|---|
| **Proxy** (fast) | `src/proxy.ts` | Only that a session cookie exists. No database. | Private page → **307** to `/login?next=<page>` |
| **Helpers** (secure) | `src/lib/api/require-user.ts` | The session in the database (`getSessionUser()`) | Page → redirect to `/login` · Route → **401** |

The proxy runs before every page and saves work when there is no cookie at all. It does not prove anything: an expired or fake cookie passes it. **Every private page and route must use a helper.** Do not rely on the layout alone either: a layout does not run again when the user moves between pages.

`getSessionUser()` is wrapped in React `cache`, so calling a helper in the layout and in the page reads the session once per request.

## Protect a new page

Put the page under `src/app/(app)/` and call `requirePageUser()` first. It returns the logged-in user.

```tsx
import { requirePageUser } from "@/lib/api/require-user";

export default async function ListsPage() {
  const user = await requirePageUser();
  // From here on, `user` is the logged-in user (id, username, name, image).
  return <h1>Lists of {user.username}</h1>;
}
```

The helpers run on the server only. A Client Component (`"use client"`) cannot call them: call the helper in the page and pass what the component needs as props.

## Protect a new route handler

Wrap the handler in `withUser()`. Without a session it answers **401** `{ "errors": { "_": "You need to log in" } }` (auth D-2, `docs/api/web_routes.md`) and your handler never runs, so there is no check to forget. Your handler receives the request, the logged-in user and the route context. Every response, errors included, gets `Cache-Control: no-store`, because it depends on who is logged in.

```ts
import { withUser } from "@/lib/api/require-user";

export const GET = withUser(async (req, user) => {
  return Response.json({ id: user.id });
});
```

With dynamic params, type the context with `RouteContext` (global in Next.js 16, no import):

```ts
// src/app/api/me/lists/[status]/route.ts
export const GET = withUser(async (req, user, ctx: RouteContext<"/api/me/lists/[status]">) => {
  const { status } = await ctx.params;
  // ...
});
```

Every `/api/me/...` and `/api/catalog/...` route uses this, even one that does not need the user. The Public API (`/api/lists/...` and `/api/movies/...`, auth D-3) uses `withApiKey()` instead: see `docs/api/api_key_routes.md`, *Using a key* (#45).

**Server Actions** (`"use server"` functions) are public POST endpoints too: anyone can call them, not only our forms. Each one reads the user inside it with `getSessionUser()` and stops when it is `null`. There are none today.

## Log in and Register pages

`/login` and `/register` (#10, #11) must:

1. **Call `redirectIfLoggedIn()` first.** Someone already logged in is sent to `/`. It checks the database, not the cookie: the proxy cannot do this redirect, because with an expired cookie it would loop between `/login` and `/`.
2. **Pass `next` through `safeNextPath()` (`@juno/shared`) before using it.** It returns `next` only when it is a path of our own site, otherwise `/`. Without it, a link such as `/login?next=https://fake-juno.com` would send the user to another site right after a real login (an *open redirect*). Do not write your own check: string rules such as "starts with `/` and not `//`" miss `/\evil.com` and tabs, which the browser rewrites to `//evil.com`. The helper parses the address like the browser does and has unit tests.

```tsx
import { redirectIfLoggedIn } from "@/lib/api/require-user";

export default async function LoginPage() {
  await redirectIfLoggedIn();
  return <LoginForm />;
}

// In the form, after POST /api/login answers 200:
router.replace(safeNextPath(searchParams.get("next")));
```

`next` keeps the query string (`/discover?q=dune`). Only the proxy sets it, when there is no cookie at all. With an expired or fake cookie, `requirePageUser()` redirects to `/login` without `next`, so after logging in the user lands on `/`.

## Add a public page

Pages anyone can open (no account) are listed in `PUBLIC_PATHS` in `src/proxy.ts`: `/login`, `/register`, `/terms`, `/privacy`, `/design-system`. The list is compared with the **whole** path (`includes`), so `/terms/old` is not public.

To add one: put it under `src/app/(public)/`, add its path to `PUBLIC_PATHS` and mark it **public** in `docs/frontend/screens.md`. Do not call `requirePageUser()` in it.

## Test it

`/api/me/lists` below is an example: use any private route that exists.

```bash
# Private page without a cookie: 307 to /login?next=%2F
curl -sk -o /dev/null -w "%{http_code} %{redirect_url}\n" https://localhost:8443/

# Private route without a cookie: 401
curl -sk -w " [%{http_code}]\n" https://localhost:8443/api/me/lists

# With a cookie from POST /api/login (curl -c jar.txt): 200
curl -sk -b jar.txt -w " [%{http_code}]\n" https://localhost:8443/api/me/lists
```
