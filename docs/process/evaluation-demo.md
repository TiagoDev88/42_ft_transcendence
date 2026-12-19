# Evaluation demo

> Owner: Bruna (Product Owner) · Issue #113 · One script for the whole evaluation, so the demo is fast and nothing is forgotten.

The evaluators check the mandatory requirements first: if one fails, the project is rejected whatever the modules. So the demo follows the same order: **setup → mandatory requirements → MVP modules → bonus modules**. Each part lists who presents it, what to show and what the evaluator must see.

---

## 1. Before the evaluation (the day before)

- [ ] **All five members present**: Bruna, Gabriela, Gabriel, Tiago and Edgar. If one is missing, the evaluation stops.
- [ ] A fresh clone of `main` on the evaluation machine.
- [ ] `.env` ready: `make env` generates the secrets; add `TMDB_READ_ACCESS_TOKEN`, `FT_CLIENT_ID` and `FT_CLIENT_SECRET` (42 app with the redirect URI `https://localhost:8443/api/auth/callback/intra42`), and `SEED_DEMO_DATA=true`.
- [ ] Internet access (TMDB and the 42 login need it).
- [ ] The certificate exported for `curl`: `docker compose cp nginx:/etc/nginx/certs/cert.pem /tmp/juno.pem` ([docs/infra/README.md](../infra/README.md), section 5).
- [ ] Three browser sessions that do not share cookies: Chrome, a Chrome incognito window, and a second Chrome profile.
- [ ] Chrome DevTools open in each one: **Console** (must stay clean) and **Network → WS** (the socket URL starts with `wss://`).
- [ ] One terminal in the project folder, with a large font.

## 2. Test accounts and data

`make` with `SEED_DEMO_DATA=true` creates four users ([apps/web/prisma/seed-data.ts](../../apps/web/prisma/seed-data.ts)). They share one password, `DEMO_PASSWORD` in that file.

| User                 | Email                | Relations                                                          | Used for                                           |
| -------------------- | -------------------- | ------------------------------------------------------------------ | -------------------------------------------------- |
| Ana (`demo_ana`)     | `ana@juno.example`   | Friend of Rui and Marta; more than 20 watched movies (second page) | Main user: lists, search, stats, API               |
| Rui (`demo_rui`)     | `rui@juno.example`   | Friend of Ana and Marta                                            | Second browser: live feed, chat, presence          |
| Marta (`demo_marta`) | `marta@juno.example` | Friend of Ana and Rui                                              | Extra friend in the feed                           |
| Leo (`demo_leo`)     | `leo@juno.example`   | No friends; a pending request to Ana                               | Third browser: "receives nothing", friend requests |

Movies are in every list, with ratings and messages between friends. To start again from zero: `make re` (deletes the database).

| Browser               | Logged in as |
| --------------------- | ------------ |
| Chrome                | Ana          |
| Incognito window      | Rui          |
| Second Chrome profile | Leo          |

## 3. The demo, in order

Times are a target; the whole demo fits in about 55 minutes.

### 3.0 Who we are (everyone · 5 min)

The evaluation sheet starts here: each member must explain their own part, and at least two must explain the whole project.

1. Each member, in one minute: their role (PO, PM, Tech Lead, Developer), what they worked on, and **one feature they implemented themselves**, shown in the app or in the code.
2. Two members (Bruna and Gabriel) give the one-minute pitch: what JUNO does, the main technologies and why, and how the team coordinated the work ([defense-prep.md](defense-prep.md), section 1).

### 3.1 Setup and one command (Gabriel · 3 min)

1. `git clone`, then `make`: every service starts and becomes healthy; `make ps` shows them.
2. `.env` is git-ignored; `.env.example` lists every variable with no secret in it.

### 3.2 Mandatory requirements (everyone · 15 min)

| Requirement                                                   | Who                                  | What to show                                                                                                                                                                                             |
| ------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend, backend and database                                | Gabriel, then Bruna, Tiago, Gabriela | `docker compose ps`: nginx, web, realtime, postgres. Then a different member explains each part: Bruna the frontend, Tiago the backend, Gabriela the database                                            |
| HTTPS everywhere                                              | Gabriel                              | The padlock on `https://localhost:8443`; `http://localhost:8080` redirects; Network → WS shows `wss://`                                                                                                  |
| Styling solution                                              | Bruna                                | Tailwind CSS 4: the design tokens in `apps/web/src/styles/tokens.css`, mapped in `apps/web/src/app/globals.css`, and one component built with utility classes                                            |
| Database schema with clear relations                          | Gabriela                             | The ER diagram in the README and the relations in `apps/web/prisma/schema.prisma` (details in 3.4)                                                                                                       |
| Sign up and log in with email and password, hashed and salted | Tiago                                | Sign up a new user; in the database, `account.password` is a hash, never the password. Explain it: Better Auth hashes with **scrypt** and a random 16-byte salt for each password, stored as `salt:hash` |
| Forms validated in the frontend and the backend               | Tiago, Bruna                         | An invalid sign-up shows field errors at once; the same request with `curl` gets a `400` with the same messages                                                                                          |
| SQL injection and XSS attempts                                | Gabriela, Edgar                      | Search for `' OR 1=1 --`: it is searched as plain text, because Prisma sends parameters, never SQL built from text. In the chat, `<b>hi</b>` shows as text, not HTML (3.8)                               |
| Bad usage handled                                             | Bruna                                | A URL that does not exist shows the 404 page; `/movies/abc` does not crash; `/login?error=constructor` shows the general message (#271)                                                                  |
| Privacy Policy and Terms of Service                           | Bruna                                | Footer links on every page; real content, not placeholders                                                                                                                                               |
| Responsive and accessible                                     | Bruna                                | DevTools device toolbar at 375 px, then desktop; navigate a form with the keyboard only                                                                                                                  |
| Latest Chrome, no console errors                              | Bruna                                | The Console of each browser stays clean during the whole demo                                                                                                                                            |
| Multi-user                                                    | Edgar                                | The three browsers act at the same time (sections 3.7 and 3.8); every one sees the right updates                                                                                                         |
| Code structure and style                                      | Gabriel                              | The folders: `apps/web` (pages and API), `apps/realtime` (sockets), `packages/shared` (schemas shared by both), `infra`; ESLint, typecheck and tests run in CI (`.github/workflows/ci.yml`)              |
| Git history                                                   | Gabriela                             | `git shortlog -sn`: commits from all five members; Conventional Commits; reviewed pull requests                                                                                                          |
| README                                                        | Bruna                                | Every section required by chapter VI                                                                                                                                                                     |

**Before the modules:** open the "Modules" section of the README. The evaluators check the sum before testing anything: 6 Major and 2 Minor modules make **14 points**, plus 5 bonus Minor modules. A module that does not work counts 0, so every demo below must pass.

### 3.3 Framework for frontend and backend · Major (Bruna, Gabriela · 3 min)

1. Open Discover: a React page consuming data.
2. Show the matching route handler (`apps/web/src/app/api/catalog/...`) and the server component that calls the service.
3. Explain how Next.js ties the two layers together: server components, route handlers, one TypeScript codebase.

### 3.4 ORM · Minor (Gabriela · 2 min)

1. `apps/web/prisma/schema.prisma` and the ER diagram in the README.
2. A query in a service, and a migration in `prisma/migrations`.

### 3.5 Advanced search · Minor (Gabriela, Bruna · 4 min)

1. **Explore:** Comedy + 2019 + minimum rating 7, sorted by "top rated"; go to page 3; change the sorting.
2. **Search by name:** "batman"; go to page 2.
3. **My lists (Ana):** _watched_ + a genre + a text, sorted by name. Clear the search and go to page 2.
4. **Backend validation:** in the DevTools Console, logged in as Ana, `await fetch("/api/catalog/explore?sort=oldest&minRating=11&page=501").then(async r => r.status + " " + await r.text())` answers `400` with the three fields `sort`, `minRating` and `page`.

### 3.6 Standard user management · Major (Tiago, Bruna · 4 min)

1. Ana edits her profile (name, bio) and sees the change on her profile page.
2. Ana uploads an avatar; Leo still shows the default avatar.
3. Rui's friend list shows Ana online; Ana closes her tab → Ana goes offline for Rui.
4. Open Rui's profile page from Ana's browser.

### 3.7 Real-time features with WebSockets · Major (Edgar · 5 min)

1. **Live feed:** Ana rates a movie → it appears in Rui's feed without reloading.
2. **Reconnection:** Rui goes Offline (DevTools → Network); Ana rates another movie; Rui goes back Online → "Reconnecting…" disappears and he sees the missed activity once.
3. **Server restart:** `docker compose restart realtime` → both browsers reconnect without reloading.
4. **Right recipients only:** Leo is not a friend: nothing appears in his feed, and he sees no online dots.

Full script: #148.

### 3.8 User interaction · Major (Edgar, Bruna · 5 min)

1. **Friends:** Leo adds `demo_rui` → Rui sees the request without reloading and accepts → Leo sees Rui in his list.
2. **Chat:** Leo and Rui exchange messages live; the unread badge; `<b>hi</b>` shows as text, not HTML.
3. **Profile:** Leo opens `/users/demo_rui`.
4. **Remove:** Leo removes Rui → Rui's list updates without reloading; the conversation becomes read-only.

Full scripts: #214 (chat) and #148.

### 3.9 Public API · Major (Tiago · 4 min)

1. Ana creates a key in Settings → API keys (shown once).
2. Without a key → `401`:
   ```bash
   curl --cacert /tmp/juno.pem https://localhost:8443/api/lists
   ```
3. With the key, the four verbs: `GET /api/lists`, `POST /api/lists/watching/movies`, `PUT /api/movies/{tmdbId}/rating`, `DELETE /api/lists/watching/movies/{tmdbId}`, with `-H "x-api-key: $KEY"`.
4. More than 60 requests in a minute → `429` with `Retry-After`.
5. The documentation: `https://localhost:8443/api/docs` (Swagger UI, "Try it out").

Routes and bodies: [docs/api/public_api_routes.md](../api/public_api_routes.md).

### 3.10 Monitoring · Major (Gabriel · 4 min)

1. Grafana asks for a login (`/grafana/`).
2. The dashboards with real data (requests, latency, sockets, TMDB calls).
3. Fire an alert live: `docker compose stop realtime` → `ServiceDown` pending, then firing; `docker compose start realtime` → resolved.
4. Prometheus is not reachable from outside; `/api/metrics` is blocked at nginx.

### 3.11 Bonus modules (≈ 12 min)

The bonus is evaluated **only if the whole mandatory part passed** and bad usage is handled (3.2). It is worth at most 5 points, and we claim exactly 5.

| Module                             | Who            | What to show                                                                                                                                           |
| ---------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OAuth 2.0 with 42                  | Tiago, Bruna   | A password user links 42 from Edit profile (password asked) → log out → "Continue with 42" → same user; the `intra42` row in `account` has no password |
| Design system                      | Bruna          | `/design-system`: tokens, palette, typography, icons and every reusable component, then the same components across the app                             |
| Health check, status page, backups | Gabriel        | `/status` all up → stop a service → shown down; the latest backup in `./backups`; delete data, `make restore`, data back                               |
| Activity analytics                 | Gabriel, Bruna | Ana's `/stats`; mark a movie as watched → the stats change; change the range; another user's stats are not reachable                                   |
| Notification system                | Gabriel        | Leo sends Ana a request → Ana's bell goes to 1 live; mark as read, mark all as read, delete; a cancelled request removes the notification              |

### 3.12 Questions and live change (everyone)

The evaluators may ask for a small change in a few minutes (a display, a function, a field). Practise beforehand: see [defense-prep.md](defense-prep.md).

## 4. If something goes wrong

| Problem                                  | What to do                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| TMDB does not answer                     | Lists, ratings, chat and friends still work (lists come from our database); explain and continue |
| The 42 login fails                       | Check `FT_CLIENT_ID` and the redirect URI; show the rest of the OAuth flow from the code         |
| A browser shows "Reconnecting…" for long | Reload it; check `docker compose ps`                                                             |
| Data is messy after many tries           | `make re` (about 3 minutes)                                                                      |
