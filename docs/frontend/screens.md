# Screens and navigation

> Issue: #53 · Owner: Bruna · Status: **Proposed**
> What each screen shows, where its data comes from, and its states. This is the functional spec the frontend issues point to.

Base design: the **Overview** screen (dark theme, blue accent, serif headings). Every other screen reuses its layout and components.

**Design file:** [JUNO — movie tracking](https://claude.ai/artifact/7hVfzoGihMgjGDRnPe3tgA) (10 screens: Overview, Discover, Movie, My lists, Activity, Friends, Messages, Profile, Settings, Log in / Sign up).
Not in the design yet: my own profile (same layout as another user's, with "Edit profile" instead of the friend buttons), mobile layouts, Privacy Policy and Terms pages.

---

## 1. Changes to the existing Overview design

| In the design | In JUNO | Why |
|---|---|---|
| Name "Reelmark" | **JUNO** | Product name |
| Series, Books (sidebar, sections, "pages" and "episodes" tiles) | Removed | Movies only |
| Planned / In progress / Completed | To be watched / Watching / Watched, + **Dropped** | JUNO's four lists |
| "Continue your stories" with progress bars | "Watching" row of MovieCards | Movies have no progress tracking |
| "Tonight's pick" hero | Last movie added to Watching, button "Mark as watched" | Recommendations are not planned |
| "12 day streak", "Your 2026 goal" | Moved to `/stats` (bonus, #33) | Not in the MVP |
| "Recent activity" (my own actions) | **Friends' live activity** with avatars | Shows the WebSockets module |
| Footer: Import / Export / Preferences | **Privacy Policy · Terms of Service** | Mandatory; import/export out of scope |
| Sidebar without social | + Friends, Chat | User interaction module |

---

## 2. Navigation map

| Sidebar item | Route | Access | Issue |
|---|---|---|---|
| Overview | `/` | logged in | #80 |
| Discover | `/discover` | logged in | #95 |
| Activity | `/activity` | logged in | #100 |
| My library · Movies | `/lists` | logged in | #92 |
| My library · Watchlist | `/lists?tab=to-be-watched` | logged in | #92 |
| Friends | `/friends` | logged in | #102 |
| Chat | `/chat`, `/chat/[userId]` | logged in | #103 |
| User card (bottom) | menu: Profile `/users/[username]`, Edit profile `/settings/profile`, API keys `/settings/api-keys`, Log out | logged in | #87, #97, #98 |
| — | `/movies/[id]` | logged in | #90 |
| — | `/login`, `/register` | logged out only | #86, #87 |
| Footer | `/privacy`, `/terms` | public | #26 |
| *(bonus)* Stats | `/stats` | logged in | #62 |
| Top bar bell *(bonus)* | `/notifications` | logged in | #142 |
| *(bonus)* Design system | `/design-system` | public | #83 |

**Top bar** (every logged-in page): date · SearchInput (Enter → `/discover?q=...`) · notifications bell with the unread count (bonus #142, → `/notifications`) · "+ Add title" (→ `/discover`).

**Redirects:** logged out on a protected page → `/login?next=<page>`. Logged in on `/login` or `/register` → `/`. How it is done: [`docs/auth/protecting_routes.md`](../auth/protecting_routes.md).

---

## 3. Screens

Every screen has four states: **loading** (skeleton), **empty**, **error** (message + retry), **success**. Each one below lists only what is specific.

### Login `/login` · #11
- Email, password, "Log in" button, link to Register.
- Error: "Invalid email or password" (never say which one is wrong).
- Space for "Continue with Google / 42" (bonus #30).

### Register `/register` · #10
- Username, email, password, confirm password.
- No display name field: the backend sets `name` to the username (Better Auth requires it). It can be changed in Edit profile.
- Inline error under each field (from the shared schema). Server errors (409): email or username already taken, shown under that field.
- After success → `/`.

### Overview `/` · #20
| Block | Content | Data |
|---|---|---|
| Header | "Good evening, {name}." + date | session |
| Hero | Last movie added to Watching: backdrop, title, year, runtime, "Mark as watched" | lists |
| Stat tiles | Movies watched · Hours watched · To be watched · Average rating | lists + ratings |
| Watching | Row of MovieCards | lists |
| Friends' activity | Last 5 ActivityItems, live, "View all →" `/activity` | activity + socket |
| Recent ratings | Average + last 3 rated movies | ratings |
| My movies | Row of MovieCards, "Browse →" `/lists` | lists |

Empty (new user): hero and rows replaced by one EmptyState "Start your library" → Discover.

### Discover `/discover` · #21
- SearchInput, filters (genre, year, rating), sorting (rating, year, title), pagination.
- All in the URL: `/discover?q=dune&genre=18&year=2021&sort=rating&page=2`.
- Results: grid of MovieCards with quick add to a list.
- Without a query: popular movies (if the backend provides them) or an EmptyState with a prompt.
- Mobile: filters in a drawer.

### Movie `/movies/[id]` · #13
- Backdrop, poster, title (serif), year, runtime, genres, synopsis, cast.
- Status selector (4 lists + remove), StarRating.
- Not found → 404 page.

### My lists `/lists` · #15, #22
- Tabs: Watching · To be watched · Watched · Dropped (`?tab=`), with counts.
- Search, genre filter and sorting inside the list (#96).
- Grid of MovieCards. EmptyState per tab.

### Activity `/activity` · #26
- Live feed of friends: "{friend} added {movie} to Watching", "{friend} watched {movie}", "{friend} rated {movie} ★4".
- New items appear on top without reload. Catch-up after reconnection, no duplicates.
- Side panel: "Online now" friends.
- Empty: "No activity yet. Add friends to see what they watch." → `/friends`.

### Notifications `/notifications` · #142 *(bonus)*
- Header "Notifications" (eyebrow "Inbox"). "N unread" / "You are all caught up." and **Mark all as read**.
- One row per notification, newest first: avatar of who caused it (an icon for account and welcome), the sentence, the time. Unread: accent bar, bold text, dot, and "Unread:" for screen readers. A click opens the related page and marks it read.
- Per row: mark as read / unread, delete. **Load more** at the end (20 per page).
- Live: new rows on top, read and deleted ones follow the other tabs; the bell's count is the same everywhere.
- Toast for each new notification caused by someone else, except on `/notifications`, in the open conversation for a message, and on `/` and `/activity` for a friend's activity (the live feed shows it).
- Empty: "No notifications" with what will show up here.
- Words and links of every type: `apps/web/src/lib/notifications/display.ts`. Contract: [`docs/realtime/events.md`](../realtime/events.md), "Notifications".

### Stats `/stats` · #62 *(bonus)*
- Header "Stats" (eyebrow "My library"), with the time zone the days are counted in.
- Period tabs (LinkTabs, in the URL): 4 weeks · 3 months (default) · 12 months · All time.
- Stat tiles: Movies watched (+ per week), Time watched (+ movies without runtime), Current streak (+ longest), Average rating (+ number of ratings).
- Panels: Movies per week (per month for All time) as columns; Top genres and My ratings as horizontal bars. Charts are HTML/CSS with the tokens; each column chart has a screen-reader table.
- Empty: "Nothing in the last {period}" / "No stats yet" → `/discover`.
- Definitions: [`docs/product/stats.md`](../product/stats.md).

### Profile `/users/[username]` · #17, #23
- Avatar, display name, username, bio (if set), member since, OnlineDot (others only).
- Stat tiles: movies per list, friends.
- Own profile: "Edit profile". Other user: friend button by state (Add friend / Request sent / Accept · Decline / Friends ▾ Remove) + "Message".
- Recent activity of that user (optional).

### Edit profile `/settings/profile` · #18
- Avatar upload with preview, remove avatar (back to default), display name, username, bio (optional, max 160 characters, Textarea with counter).
- Client checks: image type (JPG, PNG or WebP) and size (at most 2 MB), the same limits as `PUT /api/me/avatar` (`docs/api/profile_routes.md`, *Avatar*, #42). The server checks them again, from the file's content.
- **Change password**: current password, new password, confirm. Backend by Tiago (Better Auth); promised by the Terms of Service (#26).
- Danger zone at the bottom: **Delete account** (danger Button) opens a confirm Modal that says what is deleted and that it cannot be undone. After deleting, the user is logged out and sent to `/login`. Promised by the Privacy Policy (#26).

### API keys `/settings/api-keys` · #44, #49
- Tab next to Edit profile. Manage personal keys for the Public API (auth D-3) and link to the API documentation (Swagger, `/api/docs`).
- Routes and data: `docs/api/api_key_routes.md` (#44).
- Intro text: "Use an API key to access your lists from scripts or other apps. Send it in the `x-api-key` header. Limit: 60 requests per minute, shared by all your keys." + link "Read the API docs" → `/api/docs`.
- **Create a key:** Input "Key name" (required, 1 to 40 characters, e.g. "My script") + Button "Create key".
  - On success, a Modal shows the full key (`juno_...`) **once**, with a "Copy" button and the text "Copy it now. You won't be able to see it again." The Modal closes only with "I've copied it" (not by clicking outside or pressing Esc), so the key is not lost by accident.
  - The full key is never shown again: not on reload and not in the list.
- **My keys:** one row per key, newest first: name, prefix (`juno_8f3k…`), created, last used ("Never" if not used yet), "Revoke" button.
  - Revoke opens a confirm Modal: "Revoke {name}? Apps using this key will stop working. This can't be undone." On confirm, the row is removed and a success Toast appears.
- Limit: at most 5 keys per user. At the limit, "Create key" is disabled with the hint "Revoke a key to create a new one."
- Empty: EmptyState "No API keys yet. Create one to use the Public API."
- Errors: invalid name under the Input (`{ "errors": { "name": "..." } }`, D-6); other failures as an error Toast.

### Friends `/friends` · #24
- Sections: Requests received (Accept / Decline), Requests sent (Cancel), Friends (avatar, OnlineDot, Message, Remove with confirm Modal).
- Add friend: search by username.

### Chat `/chat`, `/chat/[userId]` · #25
- Left: conversations (avatar, name, last message, unread badge). Right: messages, input, send.
- Desktop: both side by side. Mobile: list, then conversation as a separate view with a back button.
- Message limits: not empty, max length (agree with Edgar).

### Privacy `/privacy`, Terms `/terms` · #12
- Static, public, linked from the footer on every page.

---

## 4. Responsive rules
- **≥1280px:** sidebar fixed, content up to ~1200px wide.
- **768–1279px:** sidebar collapsible, panels in 2 columns.
- **<768px:** sidebar as a drawer, everything in 1 column, poster rows scroll horizontally, chat as two views.
