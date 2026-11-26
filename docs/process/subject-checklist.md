# Subject checklist (ft_transcendence v21.2)

> Owner: Bruna (Product Owner) · Use at every sprint review and at the checkpoint (6 Dec).
> Every requirement of the subject, and where JUNO covers it. ❌ in the "Rejection" column = the project is **rejected** if it fails, whatever the modules.

---

## 1. General requirements (chapter III.2) · failure = rejection

| Requirement | Where it is covered | Owner | Rejection |
|---|---|---|---|
| Web app with frontend, backend **and** database | Next.js + Postgres | Gabriel / Gabriela | ❌ |
| Git: commits from **all** members, clear messages, fair distribution | Git conventions, PR flow | Everyone | ❌ |
| Containerised, runs with **one command** | docker-compose | Gabriel | ❌ |
| Compatible with latest stable **Google Chrome** | Audit #27 | Bruna | ❌ |
| **No JS warnings or errors** in the browser console | Audit #27, PR template | Everyone | ❌ |
| **Privacy Policy + Terms of Service**: accessible (footer), relevant, not placeholder | #26, footer #77 | Bruna | ❌ |
| **Multi-user**: many users logged in, concurrent actions, real-time updates to all, no race conditions | Multi-user test (Sprint 3) | Edgar / Gabriel | ❌ |

## 2. Technical requirements (chapter III.3) · mandatory

| Requirement | Where it is covered | Owner |
|---|---|---|
| Frontend **clear, responsive and accessible** on all devices | Tokens (contrast checked), components (keyboard, focus), #27 | Bruna |
| A CSS framework or styling solution | Tailwind (D-2) | Bruna |
| Credentials in `.env` (git-ignored) + `.env.example` | Infra | Gabriel |
| Database: clear schema, well-defined relations | `schema.prisma`, README schema section | Gabriela |
| Sign up + log in with email/password, **hashed and salted** | Auth + #10, #11 | Tiago / Bruna |
| **All forms validated in frontend AND backend** | Shared schemas (D-6) | Tiago / Bruna / everyone |
| **HTTPS** for every connection to the backend (browser, scripts, external API) | Reverse proxy, `wss://` | Gabriel |

## 3. Team organisation (chapter II.1)

| Requirement | Covered |
|---|---|
| Roles PO, PM, Tech Lead, Developers assigned | ✅ Bruna PO · Gabriela PM · Gabriel Tech Lead · all developers |
| All roles documented in the README | #112 |
| At the evaluation, explain: roles, how work was organised, how the team communicated, each member's contribution | #116 |

## 4. Our modules vs the subject's exact criteria

| Module | Pts | Subject criteria | Watch out |
|---|---|---|---|
| Framework front + back (Next.js) | 2 | Full-stack framework counts as both **only if both front and back capabilities are used** | The backend must really use Next.js route handlers / Server Actions (not only the Express socket service) |
| ORM | 1 | Use an ORM | — |
| Advanced search | 1 | Filters, sorting, pagination | All three must be demonstrable together (#95) |
| Standard user management | 2 | Update profile · avatar with default · friends + **online status** · profile page | Online status must be visible (#23, #24) |
| Public API | 2 | Secured API key, rate limiting, documentation, **at least 5 endpoints** with GET, POST, PUT, DELETE | 5 endpoints minimum |
| WebSockets | 2 | Real-time updates across clients · connection/disconnection handled gracefully · efficient broadcasting | Show reconnection in the demo (#19, #26) |
| User interaction | 2 | Basic chat · profile system · friends (add/remove, list) | Without chat = 0 points |
| Monitoring (Prometheus + Grafana) | 2 | Prometheus metrics · exporters · custom dashboards · alerting rules · **secured Grafana** | — |
| **Total MVP** | **14** | | |
| *Bonus* OAuth 2.0 | 1 | Remote auth (Google, GitHub, 42…) | — |
| *Bonus* Notifications | 1 | **ALL** creation, update and deletion actions | ⚠️ Broader than "friend requests and messages": every create/update/delete in JUNO needs a notification (#142) |
| *Bonus* Custom design system | 1 | Colour palette, typography, **icons**, at least 10 reusable components | ⚠️ "Icons" is named explicitly: show them on /design-system (#83) |
| *Bonus* Health check / status page | 1 | Health check + status page + automated backups + disaster recovery procedure | — |
| *Bonus* User activity analytics dashboard | 1 | (no detail in the subject) | Keep it clearly "insights", with charts (#32, #33) |
| **Total bonus** | **5** | Max 5 counted. Only after the 14 are validated. Each needs a **README justification** | |

**Evaluation rule:** each claimed module is demonstrated. Not fully functional = **0 points**.

## 5. Reserve modules that fit JUNO

If a bonus module fails, these fit our product (decide at the checkpoint, not before):

| Module | Pts | Why it fits | Effort |
|---|---|---|---|
| **Server-Side Rendering (SSR)** | 1 | Next.js already renders on the server. Needs: public movie pages with SEO metadata (`generateMetadata`, Open Graph), explained performance gain | Low for the frontend |
| **PWA** (offline + installable) | 1 | Users check their lists on the phone | Medium (service worker, offline view of lists) |
| **File upload and management** | 1 | Avatar upload exists, but the module asks for multiple file types, previews, progress bar, deletion, access control | Medium |
| GDPR compliance | 1 | Privacy page already exists; needs data request, deletion, export, confirmation emails | Medium-high |

## 6. README (chapter VI) · written in English

| Section | Content | Who |
|---|---|---|
| **First line, italic** | *This project has been created as part of the 42 curriculum by login1, login2, …* | PO |
| Description | Name, goal, overview, key features | PO |
| Instructions | Prerequisites (software, versions, `.env` setup), step-by-step run | Gabriel |
| Resources | References + **how AI was used, for which tasks and which parts** | Everyone (keep notes!) |
| Team Information | Role(s) and responsibilities per member | PO |
| Project Management | Organisation, tools, communication channels | PM / PO |
| Technical Stack | Front, back, database **and why**, other libraries, justification | Tech Lead |
| Database Schema | Visual or description, tables, relations, key fields and types | Gabriela |
| Features List | Every feature, **who worked on it**, what it does | PO |
| Modules | Every module, points, **justification**, how implemented, who | PO + owners |
| Individual Contributions | Per member: what they built, **challenges and how they were solved** | Each member |

## 7. Evaluation

- Every member must explain the whole project and their contribution.
- A **small live modification** may be requested (change a display, a function, a data structure) in a few minutes.
- Only the content of the Git repository is evaluated.
