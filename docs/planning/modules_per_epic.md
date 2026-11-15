# 🧩 Modules per Epic (ft_transcendence · JUNO)

The subject requires **14 points** to complete the project (Major = 2 pts, Minor = 1 pt). Extra modules only count as a bonus once the 14 are complete, with a **maximum of 5 bonus points**.

Our target is therefore **14 MVP points + 5 BONUS points = 19**.

> A module that is not fully functional at the evaluation is worth **0 points**. The full subject criteria for each module are copied into its module issue on GitHub.

JUNO is a movie tracking platform inspired by TV Time: search movies, keep four status lists (*watching, to be watched, watched, dropped*), rate them, and interact with friends in real time. Series are out of scope (team decision, 2026-11-14).

---

## 👥 Who owns what

| Member | Role | Epic | MVP | BONUS |
|---|---|---|---|---|
| **Gabriela** | Project Manager / Scrum Master | Core Backend & Data | 2 pts | 0 pts |
| **Tiago** | Developer | Identity & Security | 4 pts | 1 pt |
| **Edgar** | Developer | Real-Time Social Hub | 4 pts | 1 pt |
| **Bruna** | Product Owner | Frontend & UX/UI | 2 pts | 1 pt |
| **Gabriel** | Tech Lead / Architect | Infra, DevOps & Analytics | 2 pts | 2 pts |
| | | **Total** | **14 pts** | **5 pts** |

Points measure modules, not workload. Gabriela carries the Product Base and the PM role, and Bruna builds the interface of almost every module.

---

## 🏗️ Epic 1 · Core Backend & Data
**Owner:** Gabriela · **Role:** Project Manager / Scrum Master

### MVP (2 pts)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| Use an ORM for the database (Prisma) | Minor | 1 | Models for users, movies and genres, status lists, ratings, friendships and messages. Versioned migrations. | Gabriela |
| Advanced search with filters, sorting and pagination | Minor | 1 | Explore movies with filters (genre, year), sorting (most recent, most popular, top rated) and pagination, through TMDB. Search by name on its own page. Filter the user's own lists by genre. | Back: Gabriela · Front: Bruna |

### BONUS
None.

### Outside the module points
- **Product Base** (0 pts): TMDB integration, movie pages, the four status lists, ratings.

---

## 🔐 Epic 2 · Identity & Security
**Owner:** Tiago · **Role:** Developer

### MVP (4 pts)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| Standard user management and authentication | Major | 2 | Edit profile, avatar upload with a default avatar, profile page, friends with online status (built once, in the User interaction module). | Back: Tiago · Front: Bruna · Schema: Gabriela |
| Public API (API key, rate limiting, documentation, 5+ endpoints) | Major | 2 | REST API to read and manage the user's data: GET, POST, PUT and DELETE endpoints protected by an API key, with request limits and documentation. | Tiago · Data queries: Gabriela · Docs page (if any): Bruna |

### BONUS (1 pt)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| Remote authentication with OAuth 2.0 | Minor | 1 | "Sign in with Google" and/or 42. | Back: Tiago · Login buttons: Bruna · HTTPS callbacks: Gabriel |

---

## 💬 Epic 3 · Real-Time Social Hub
**Owner:** Edgar · **Role:** Developer

### MVP (4 pts)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| Real-time features using WebSockets | Major | 2 | Isolated Socket.io microservice: live activity feed (a friend adds a movie to a list, marks it as watched or rates it, and it appears instantly), online presence, automatic reconnection, efficient broadcasting. | Edgar · Front: Bruna · `wss://` proxy: Gabriel |
| Allow users to interact with other users | Major | 2 | Basic chat between friends, profile visible to others, friends system (request, accept, remove, list). | Edgar · Front: Bruna · Schema: Gabriela |

### BONUS (1 pt)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| A complete notification system | Minor | 1 | In-app real-time notifications: friend requests and acceptances, new messages, relevant activity. Covers creation, update and deletion actions. | Edgar · Front: Bruna · Table: Gabriela |

---

## 🎨 Epic 4 · Frontend & UX/UI
**Owner:** Bruna · **Role:** Product Owner

### MVP (2 pts)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| Use a framework for both the frontend and backend (Next.js) | Major | 2 | React pages and components for the frontend, route handlers and Server Actions for the backend. Also carries the CSS framework and the responsive base layout. | Front: Bruna · Back: Gabriela |

### BONUS (1 pt)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| Custom-made design system with reusable components | Minor | 1 | Colour palette, typography, icons and at least 10 reusable components, used across the app. | Bruna |

---

## ⚙️ Epic 5 · Infra, DevOps & Analytics
**Owner:** Gabriel · **Role:** Tech Lead / Architect

### MVP (2 pts)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| Monitoring system with Prometheus and Grafana | Major | 2 | Metrics for requests, errors, latency, active WebSocket connections and TMDB calls, with custom dashboards, alerting rules and protected Grafana access. | Gabriel · Each service exposes its own metrics |

### BONUS (2 pts)
| Module | Type | Pts | What JUNO implements | Who executes |
|---|---|---|---|---|
| Health check and status page with backups and disaster recovery | Minor | 1 | Health endpoint per service, status page, automatic Postgres backups and a documented restore procedure. | Gabriel · Each service exposes `/health` |
| User activity analytics and insights dashboard | Minor | 1 | Personal statistics in the style of TV Time: total time watched, movies per week, most watched genres, rating distribution. | Gabriel · Charts: Bruna · Data: Gabriela |

---

## 📋 Work that is not a module

| Item | Points | Owner |
|---|---|---|
| **Mandatory Requirements** (one-command deploy, HTTPS, `.env`, Git conventions, email/password login, input validation, Privacy Policy and Terms of Service, multi-user test, Chrome audit, README) | 0 (a failure means rejection) | Whole team (Epic: Transversal) |
| **Product Base** (TMDB, movie pages, lists, ratings) | 0 | Gabriela |

---

## ✅ Preparing the MVP for the bonus modules

The bonus modules are only "extras" if the MVP is built with these four preparations. Without them, the bonus turns into rework in Sprint 4.

1. **User model easy to extend for OAuth:** the `ExternalAccount` table (provider + id) and a nullable password are an additive migration in Sprint 4. The database can be reset and seeded again (see `docs/database/er_diagram_mvp.md`).
2. **Date and time when a movie is marked as watched:** the activity dashboard cannot be rebuilt retroactively. Also store runtime and genre.
3. **A single place that emits events:** every action calls it (it feeds the activity feed in the MVP). Notifications plug into it later.
4. **Reusable components from the start:** Bruna builds shared components from Sprint 1, so the design system only has to be formalized.

---

## ✂️ Left out (reserve)

| Module | Pts |
|---|---|
| Advanced permissions system (Roles/Admin) | 2 |
| Support for additional browsers | 1 |
| Complete 2FA system | 1 |
| Support for multiple languages (i18n) | 1 |

These have no strong fit with JUNO's features. They are candidates if a bonus module fails or time remains after the Sprint 3 checkpoint.

---

## ⚠️ Shared work between modules

- **Friends, online status and profile page** are required by both *Standard user management* and *User interaction*. They are built **once** (by Edgar and Bruna), and both modules point to it. Both checklists must pass at the evaluation.
- **Chat** is required by the subject for *User interaction*. Without it, that module is worth 0.
