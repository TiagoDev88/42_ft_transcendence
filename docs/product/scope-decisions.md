# Product scope decisions

> Issue: #55 · Owner: Bruna (Product Owner) · Date: 2026-11-15
> Status: **Accepted** for decisions already taken by the team, **Proposed** for the rest.

---

## P-1 · Movies only, for now
**Status:** Accepted

JUNO tracks **movies only**. Series, seasons and episode tracking move to "Not planned". They can come back after the evaluation.

**What it changes:**
| Area | Before | Now |
|---|---|---|
| Title pages | Movie and series, seasons, episodes | Movie page only |
| Tracking | Episodes watched, progress per series | A movie is in one of the 4 lists; "watched" stores date and time |
| Ratings | Episodes, movies, series | Movies |
| Search filters | Type, genre, year, rating | Genre, year, rating |
| Activity feed | Friend marks an episode or rates a title | Friend adds a movie to a list, watches it or rates it |
| Stats (bonus) | Episodes per week | Movies per week; total time = sum of runtimes |
| Public API | Lists, titles, ratings | Same endpoints, movies only |

## P-2 · Product name: JUNO
**Status:** Accepted. The initial design ("Reelmark") is renamed.

## P-3 · The four lists stay
**Status:** Proposed

Watching · To be watched · Watched · Dropped. For movies, *Watching* means "started and not finished". A movie is in at most one list at a time.

## P-4 · Interface language: English
**Status:** Proposed. One language in the interface, code and docs. No multi-language support.

## P-5 · Optional features
| Feature | Decision | Status |
|---|---|---|
| Mark a whole season as watched | Dropped (no series) | Accepted |
| Share a title in a chat conversation | Not in MVP. Candidate after Sprint 3 if time remains | Proposed |

## P-6 · Overview extras moved to the stats bonus
**Status:** Accepted

From the initial design: "Tonight's pick" is removed (recommendations are not planned). "Watch streak" and "Yearly goal" move to the stats page (bonus, issue #62).

## P-7 · Sidebar sections
**Status:** Accepted. **Discover** = search page. **Activity** = friends' live feed.

---

## Impact per owner (to send to the team)

| Owner | What changes for them |
|---|---|
| **Gabriela** (schema, TMDB) | No seasons/episodes tables. Each list entry stores status; "watched" stores **date and time**. Keep **runtime and genres** per movie (stats bonus). Bonus: `yearlyGoal` field on the user (#62). TMDB only movie endpoints. |
| **Tiago** (auth, public API) | Public API endpoints about movies only. Agree validation library for shared schemas (D-6). Avatar size and type limits: agreed, JPG, PNG or WebP, at most 2 MB (`docs/api/profile_routes.md`, #163, #42). |
| **Edgar** (real time, social) | Activity events: one `activity:new` event with `kind` = `list`, `watched` or `rating` (contract proposed in PR #153). Message length limit. Notifications bonus: the subject asks for **all** creation, update and deletion actions, not only friend requests and messages: list every create/update/delete in JUNO and give each a notification. |
| **Gabriel** (infra, analytics) | Stats: movies per week, hours from runtimes, genres, rating distribution, + streak and yearly goal (bonus). Status page: TMDB as "movie data source". |

## Updated "Not planned" list
- Series, seasons and episode tracking *(new)*
- Recommendations ("Tonight's pick") *(new)*
- Import / export of a library *(new)*
- Light theme *(new)*
- Advanced permissions and an admin area
- Two-factor authentication
- Additional languages
- Support for browsers other than Chrome
- Comments and reactions
- Release calendar and reminders
