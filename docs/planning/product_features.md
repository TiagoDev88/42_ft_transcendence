# 🎬 JUNO Features (what the user can do)

JUNO is a **movie** tracking platform inspired by TV Time (working name: JUNO). This document describes what a **user** can do in the platform, for the 14 MVP points and the 5 BONUS points.

For who builds what, see `modules_per_epic.md`. For when, see `epics_by_sprint.md`. The subject's exact criteria for each module live in its GitHub module issue.

> Features marked *(optional)* are nice-to-have ideas that are not required by the module's criteria. Decide in Sprint 0 whether they stay.

---

## At a glance

| Area | Features | List |
|---|---|---|
| Core tracking | Movie pages, four status lists, ratings | Product base |
| Account and profile | Sign up, log in, profile, avatar | MVP |
| Search | Search, filters, sorting, pagination | MVP |
| Friends and chat | Friends, profiles of others, 1:1 chat | MVP |
| Live activity | Live feed, online presence | MVP |
| Developer API | API key, endpoints, documentation | MVP |
| Sign in with Google/42 | OAuth login | BONUS |
| Notifications | Real-time in-app alerts | BONUS |
| Consistent design | Shared look and feel | BONUS |
| Status page | Service status page | BONUS |
| Personal stats | Watch statistics dashboard | BONUS |

---

## 1. Core tracking (Product Base, no module points)

This is the heart of JUNO. Everything else builds on it.

**Movie pages**
- Open a movie page with poster, synopsis, genres, cast and TMDB rating.

**The four status lists**
- Add a movie to one of four lists: *watching*, *to be watched*, *watched* or *dropped*.
- Move a movie between lists, or remove it.
- View each list with its movies.

**Ratings**
- Rate a movie.
- Change or remove a rating.

When a movie moves to *watched*, the date and time are saved, so the personal stats bonus can be built later.

---

## 2. Platform basics (mandatory requirements the user sees)

- **Sign up and log in** with email and password. Log out at any time.
- Pages that require an account are protected.
- **Privacy Policy** and **Terms of Service** pages, reachable from the footer on every page.
- The site works on phone, tablet and desktop.
- All connections use HTTPS.
- Many users can use JUNO at the same time without affecting each other.
- Forms show clear validation errors.

---

## 3. MVP features (14 points)

### 3.1 Account and profile *(Standard user management, 2 pts)*
- My profile has three fields: a **username** (unique, public, chosen at sign-up), a **display name**, and an **avatar**.
- Edit my username and display name.
- Upload an avatar. If I do not, a default avatar is shown.
- Have a profile page that shows my username, display name, avatar and lists.
- Add other users as friends and see whether they are online.

### 3.2 Search *(Advanced search, 1 pt)*
Two pages, because TMDB cannot combine text with filters (confirmed by the TMDB proof of concept):

**Search by name**
- Search movies by title.
- Move through results page by page.

**Explore**
- Filter movies by genre and year, and combine the two.
- Sort by *most recent* (released movies only), *most popular* or *top rated*.
- Move through results page by page (up to 500 pages, TMDB's limit).

**My lists**
- Filter my own lists by genre (for example, my comedies in *watching*).

> Catalog search and Explore run through TMDB; my lists run on our database. Routes, sort rules and validation: `docs/tmdb/using_tmdb.md`, section 5 and 6.

### 3.3 Friends and chat *(User interaction, 2 pts)*
- Send, accept and decline friend requests, and remove friends.
- See my friends list.
- Open the profile of another user.
- Chat one-to-one with a friend, sending and receiving messages.
- Share a title with a friend inside a conversation *(optional)*.

### 3.4 Live activity *(WebSockets, 2 pts)*
- See my friends' activity appear **live**, without reloading: when a friend adds a movie to a list, marks it as watched or rates it, it shows up right away.
- See which friends are online right now.
- Messages arrive instantly.
- If my connection drops, JUNO reconnects on its own and catches up.

### 3.5 Developer API *(Public API, 2 pts)*
For users who want to use their JUNO data from their own tools.
- Get a personal **API key**, give it a name, see it **only once** when it is created, and revoke it (it stops working right away).
- Use the API to **read** my lists, **add** a movie to a list, **update** a rating and **remove** a movie from a list.
- Read the **API documentation**.
- Requests are limited per key, and going over the limit returns a clear error.

Suggested endpoints, to validate in Sprint 0:

| Verb | Endpoint | What it does |
|---|---|---|
| GET | `/api/lists` | My lists |
| GET | `/api/titles/{id}` | Title details |
| POST | `/api/lists/{id}/items` | Add a title to a list |
| PUT | `/api/items/{id}/rating` | Update a rating |
| DELETE | `/api/lists/{id}/items/{titleId}` | Remove a title from a list |

> ⚠️ **Draft, owned by Tiago (Public API).** These routes predate the movies-only schema and will be redefined by Tiago. They must match the schema: a list is not a table with its own `id`, it is the `status` of a `Tracking` row, and ratings live in their own table (`TitleRating`). So routes identify a movie by its TMDB id and a list by its status. Core Backend (Gabriela) provides the data queries as shared services. See `docs/database/er_diagram_mvp.md`.

### 3.6 Behind the scenes (no direct user feature)
These modules do not add a screen, but the others depend on them.

| Module | What it makes possible |
|---|---|
| Framework for frontend and backend (Next.js, 2 pts) | Fast, responsive pages and the server logic behind them |
| ORM (Prisma, 1 pt) | Safe, consistent storage of all user data |
| Monitoring with Prometheus and Grafana (2 pts) | The team can watch performance and errors, and gets alerts when something breaks |

---

## 4. BONUS features (5 points)

Only built after the 14 MVP points are working.

### 4.1 Sign in with Google or 42 *(OAuth 2.0, 1 pt)*
- Log in with an existing Google and/or 42 account instead of creating a new password.

### 4.2 Notifications *(1 pt)*
- Receive in-app notifications in real time, for example:
  - a friend request, and when someone accepts mine;
  - a new message;
  - relevant activity from friends.
- See unread notifications and mark them as read.
- The exact list of events will be finalized and documented.

### 4.3 Consistent design *(Custom design system, 1 pt)*
- The whole platform shares the same look and feel: colours, typography, icons and reusable components (at least 10).

### 4.4 Status page *(Health check, 1 pt)*
- A page shows whether JUNO's services are running (website, real-time service, database, movie data source).
- Behind the scenes: automatic database backups and a documented restore procedure.

### 4.5 Personal stats *(Activity dashboard, 1 pt)*
- See statistics about my own viewing:
  - total time watched;
  - movies watched per week;
  - most watched genres;
  - distribution of my ratings.
- Charts instead of raw numbers.

---

## 5. Not planned

These are not in scope for now. Some are ideas for the future.

- Advanced permissions and an admin area
- Two-factor authentication
- Additional languages (the interface language is still to decide; English is suggested)
- Support for browsers other than Chrome
- **Series, seasons and episodes** (episode tracking, progress per series, episode ratings). Removed to keep the MVP simple: JUNO tracks movies only
- Comments and reactions
- Release calendar and reminders
- Recommendations
