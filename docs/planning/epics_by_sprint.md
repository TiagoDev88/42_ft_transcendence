# 🗓️ Sprint Matrix by Team Member (ft_transcendence · JUNO)

This document details the technical focus of each team member over the 6 weeks. Because the team works after hours, the goal is **parallel, non-blocking work**.

> **Status:** proposed plan. The module list is final. The detailed tasks of each module will be created in GitHub during Sprint 0 and may adjust what is written here.

**Team:** Gabriela (PM / Scrum Master) · Bruna (Product Owner) · Gabriel (Tech Lead / Architect) · Tiago (Developer) · Edgar (Developer)

**Targets:** 14 MVP points + 5 BONUS points. Sprints 1 to 3 close the 14 points and every mandatory requirement. Sprint 4 is for the bonus. Sprint 5 is a code freeze.

---

## 🏃 Sprint 0: Exploration and organization (9 Nov – 15 Nov)
**Goal:** Remove technical unknowns, close the open decisions and prepare the ground.

| Member | Focus |
|---|---|
| **Gabriela** (PM) | Final ER diagram and `schema.prisma` (single owner). TMDB proof of concept (fetch data with the API key). Decide: local catalog or live TMDB calls. Git and commit conventions. Finish the GitHub Project. |
| **Bruna** (PO) | Choose the CSS framework and UI libraries, define colours and fonts, draw basic wireframes of the main JUNO screens. List the shared base components. |
| **Tiago** | Decide the session strategy (NextAuth or manual JWT), including how the Socket.io service will validate the session. Research API keys and rate limiting. Choose the validation library. |
| **Edgar** | Proof of concept: an isolated Express + Socket.io server connected to a plain HTML page. Agree with Tiago on session validation. Design the single place that emits events. |
| **Gabriel** (Tech Lead) | Initial `docker-compose.yml` (Next.js + Postgres) so the team can clone and run it. `.env` and `.env.example`. HTTPS reverse proxy proof of concept. CI skeleton. |

**Also this week:** merge the pull request with the `docs/` folder, create the tasks of every module, and decide the final stack.

---

## 🏃 Sprint 1: MVP Part 1, foundation and authentication (16 Nov – 22 Nov)
**Goal:** The site opens, users can register and log in, and the database is structured. Everyone can run the project with one command.

| Member | Focus |
|---|---|
| **Gabriela** | Prisma schema and migrations (users with a required password, titles, lists, episodes with watched date and time). OAuth fields come with the bonus, see `docs/database/er_diagram_mvp.md`. Start the TMDB integration. README skeleton in English. |
| **Bruna** | Next.js base structure, CSS framework, responsive base layout (navbar, sidebar, footer). Login and registration screens. Start the shared components. |
| **Tiago** | Email and password registration and login with hashed, salted passwords. Sessions and protected routes. Shared input validation base. |
| **Edgar** | Socket.io microservice running in Docker, validating the session. Presence groundwork. Agree the friendship and message tables with Gabriela. |
| **Gabriel** | One-command deploy stable, HTTPS reverse proxy (including `wss://`), CI (lint and build), protect `main`. Postgres volume persists. |

---

## 🏃 Sprint 2: MVP Part 2, product base and social engine (23 Nov – 29 Nov)
**Goal:** Users manage their lists and interact in real time.

| Member | Focus |
|---|---|
| **Gabriela** | Product Base: title data, the four status lists, episode tracking, ratings. Route handlers for them. |
| **Bruna** | Title pages, list screens, episode checklist, rating controls. Profile screens. |
| **Tiago** | Standard user management: profile editing, avatar upload (validated, stored in a volume), profile page logic. |
| **Edgar** | WebSockets: presence, live activity feed, automatic reconnection. User interaction: friends system and chat. Build the single place that emits events. |
| **Gabriel** | Prometheus base and service metrics wiring. Docker networking so Next.js and the Socket.io service talk without breaks. |

---

## 🏃 Sprint 3: MVP Part 3, search, API and monitoring (30 Nov – 6 Dec)
**Goal:** Close the **14 MVP points**. One team member is absent from 2 to 5 Dec, so their tasks must be reassigned at the Sprint 3 planning and no critical work should depend on them that week.

| Member | Focus |
|---|---|
| **Gabriela** | Advanced search (filters, sorting, pagination). Support the Public API with data queries. |
| **Bruna** | Search UI. Finish friends and chat screens. Privacy Policy and Terms of Service pages. Chrome audit with a clean console. |
| **Tiago** | Public API: API key, rate limiting, endpoints (GET, POST, PUT, DELETE) and documentation. |
| **Edgar** | Finish chat and friends. WebSocket hardening (reconnection, efficient broadcast). Multi-user concurrency test. |
| **Gabriel** | Grafana dashboards, alerting rules and protected access. Support the multi-user test. |

### 🚩 Checkpoint (6 Dec)
Can all 14 points be demonstrated, following each module's demo script? If not, Sprint 4 is used to close them, **not** to start the bonus.

---

## 🏃 Sprint 4: Bonus modules and polish (7 Dec – 13 Dec)
**Goal:** The 5 bonus points, only after the checkpoint.

| Member | Focus |
|---|---|
| **Gabriela** | Support the bonus modules with data (watched episodes for the dashboard, notifications table). Review the README so far. Cover for whichever module is behind. |
| **Bruna** | Custom design system (palette, typography, icons, at least 10 documented reusable components). Screens for OAuth, notifications and the dashboard. |
| **Tiago** | OAuth 2.0 (Google and/or 42). |
| **Edgar** | Notification system (plugged into the single events place, covering creation, update and deletion actions). |
| **Gabriel** | Health check and status page with automated backups and restore procedure. User activity analytics dashboard. |

---

## 🛑 Sprint 5: Code freeze and cross-testing (14 Dec – 20 Dec)
**Goal:** Break it and validate it before the evaluation. **No new code**, only fixes.

**Everyone:**
- **Cross-testing:** members exhaustively validate the modules built by their teammates (for example, Edgar tries to break Tiago's forms).
- **Docker from scratch:** destroy the project's environment completely (`docker compose down -v --rmi all`) and check that the application starts perfectly with one command. Avoid `docker system prune -a`, which deletes everything Docker holds on the machine, not only this project.
- **Final audits:** console clean on Chrome, mandatory requirements checklist, every module's demo script run by someone who did not build it.
- **README:** final version in English, with every required section, including how AI was used.
- **Defense rehearsal:** each person explains a teammate's module, and practices a small live code change, since evaluators may ask for one.
