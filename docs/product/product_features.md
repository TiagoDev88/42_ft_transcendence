# 🎬 JUNO Features (what the user can do)

JUNO is a **movie** tracking platform inspired by TV Time. This document describes what a **user** can do in the platform, for the 14 MVP points and the 5 BONUS points.

For who builds what, see `../planning/modules_per_epic.md`. For when, see `../planning/epics_by_sprint.md`. For the scope decisions taken in Sprint 0, see `scope-decisions.md`. For the screens, see `../frontend/screens.md`. The subject's exact criteria for each module live in its GitHub module issue.

> **Sprint 0 update:** JUNO tracks **movies only** for now. Series, seasons and episode tracking moved to "Not planned".

---

## At a glance

| Area | Features | List |
|---|---|---|
| Core tracking | Movie pages, four status lists, ratings | Product base |
| Account and profile | Sign up, log in, profile, avatar | MVP |
| Discover | Search, filters, sorting, pagination | MVP |
| Friends and chat | Friends, profiles of others, 1:1 chat | MVP |
| Live activity | Live feed, online presence | MVP |
| Developer API | API key, endpoints, documentation | MVP |
| Sign in with Google/42 | OAuth login | BONUS |
| Notifications | Real-time in-app alerts | BONUS |
| Consistent design | Shared look and feel | BONUS |
| Status page | Service status page | BONUS |
| Personal stats | Watch statistics, streak and yearly goal | BONUS |

---

## 1. Core tracking (Product Base, no module points)

**Movie pages**
- Open a movie page with backdrop, poster, synopsis, year, runtime, genres and cast.

**The four status lists**
- Add a movie to one of four lists: *watching*, *to be watched*, *watched* or *dropped*. A movie is in at most one list.
- Move a movie between lists, or remove it.
- View each list with its movies.

**Ratings**
- Rate a movie, change or remove the rating.

**Overview (home)**
- See a summary of my library: the last movie I started, my stats, what I am watching, my recent ratings and my friends' latest activity.

Every movie marked as watched is saved with its date and time, and each movie keeps its runtime and genres, so the personal stats bonus can be built later.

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
- My profile has a **username** (unique, public, chosen at sign-up), a **display name**, an **avatar** and an optional **bio** (up to 160 characters).
- The display name starts equal to my username; I can change it later.
- Edit my username, display name and bio.
- Upload an avatar. If I do not, a default avatar is shown.
- Have a profile page that shows my username, display name, avatar, bio and lists.
- Delete my account from Settings. Everything that belongs to me is deleted with it (lists, ratings, friendships, messages, API keys, sessions, avatar), as the Privacy Policy promises.
- Add other users as friends and see whether they are online.

### 3.2 Discover *(Advanced search, 1 pt)*
- Search movies by text.
- Filter results by genre, year and rating, and combine filters.
- Sort results (by rating, year or title).
- Move through results page by page.
- Search and filter my own lists (for example, my comedies in *to be watched*).

### 3.3 Friends and chat *(User interaction, 2 pts)*
- Send, accept and decline friend requests, and remove friends.
- See my friends list.
- Open the profile of another user.
- Chat one-to-one with a friend, sending and receiving messages.

### 3.4 Live activity *(WebSockets, 2 pts)*
- See my friends' activity appear **live**, without reloading: when a friend adds a movie to a list, watches it or rates it, it shows up right away (Activity page and Overview).
- See which friends are online right now.
- Messages arrive instantly.
- If my connection drops, JUNO reconnects on its own and catches up.

### 3.5 Developer API *(Public API, 2 pts)*
For users who want to use their JUNO data from their own tools.
- Get a personal **API key**, give it a name, see it **only once** when it is created, and revoke it (it stops working right away).
- Use the API to **read** my lists, **add** a movie to a list, **update** a rating and **remove** a movie from a list.
- Read the **API documentation**.
- Requests are limited per user (all of their keys together), and going over the limit returns a clear error.

Endpoints, as decided in `docs/auth/decisions.md` (D-3). Movies are identified by their TMDB id and lists by their status (`to_be_watched`, `watching`, `watched`, `dropped`), so internal ids never leave the backend.

| Verb | Endpoint | What it does |
|---|---|---|
| GET | `/api/lists` | All my lists at once *(proposed 6th endpoint, to confirm with Tiago)* |
| GET | `/api/lists/{status}` | My movies in one list |
| GET | `/api/movies/{tmdbId}` | Movie details |
| POST | `/api/lists/{status}/movies` | Add a movie to a list *(if it is already in another list: move it, to confirm with Tiago)* |
| PUT | `/api/movies/{tmdbId}/rating` | Set or update my rating (1 to 5) |
| DELETE | `/api/lists/{status}/movies/{tmdbId}` | Remove a movie from a list |

### 3.6 Behind the scenes (no direct user feature)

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
- Receive in-app notifications in real time for every creation, update and deletion that concerns me: a friend request, an accepted request, a removed friend, a new message, what my friends add, watch and rate, and changes to my own account (password, profile, avatar, API keys, 42 login).
- See unread notifications on the bell, mark them as read (one or all) or unread, and delete them.
- Notifications whose cause is gone disappear on their own (a cancelled request, a movie removed from a friend's list).

### 4.3 Consistent design *(Custom design system, 1 pt)*
- The whole platform shares the same look and feel: colours, typography, icons and reusable components (at least 10), documented on a design system page.

### 4.4 Status page *(Health check, 1 pt)*
- A page shows whether JUNO's services are running (website, real-time service, database, movie data source).
- Behind the scenes: automatic database backups and a documented restore procedure.

### 4.5 Personal stats *(Activity dashboard, 1 pt)*
- See statistics about my own viewing, as charts:
  - total time watched;
  - movies watched per week;
  - most watched genres;
  - distribution of my ratings;
  - watch streak (consecutive days with a movie watched);
  - yearly goal (set a number of movies and follow my progress).

---

## 5. Not planned

- Series, seasons and episode tracking
- Recommendations
- Import / export of a library
- Light theme
- Advanced permissions and an admin area
- Two-factor authentication
- Additional languages
- Support for browsers other than Chrome
- Comments and reactions
- Release calendar and reminders
