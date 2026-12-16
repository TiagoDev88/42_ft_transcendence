# Defense preparation

> Owner: Bruna (Product Owner) · Issue #116 · What each of us must be able to explain, and how we practise.

The subject (chapters II and VIII) says every member must explain the whole project and their own contribution, and the evaluators may ask for a small change, live, in a few minutes.

## 1. Product Owner talking points

**How the roles were distributed.** Five members, every one also a developer. Bruna is Product Owner, Gabriela Project Manager, Gabriel Tech Lead; Tiago and Edgar are developers. Each member owns an epic, and each module has one owner who answers for it. Details: README, "Team Information".

**How the work was organised.** Kanban on GitHub Projects, weekly sprints from 9 Nov to 20 Dec. An issue enters a sprint only with acceptance criteria and a demo script (Definition of Ready). Routes and socket events were written as contracts before the code, so frontend and backend could work at the same time. Checkpoint on 6 Dec: the 14 MVP points demonstrable; then the bonus modules; code freeze on 14 Dec.

**How the team communicated.** A team meeting every Monday to review the sprint and split the tasks; daily contact in person at 42 and in a WhatsApp group created for the project; decisions written down in the issues and in `docs/`.

**What each member did.** README, "Features List" and "Individual Contributions".

**Why JUNO.** A movie tracker is a real product with social features, so the modules fit together: lists and ratings feed the live activity, friends unlock chat and notifications, and the same data serves the Public API and the stats.

**Scope decisions.** Movies only (TV series left out on 14 Nov, so every feature could be finished); only 42 for OAuth (Google not planned); unlinking 42 left out during the freeze (#236).

## 2. What each member must be able to explain

| Member   | Own part                                                | Plus one module of someone else                           |
| -------- | ------------------------------------------------------- | --------------------------------------------------------- |
| Bruna    | Every screen, the design system, the README             | Real-time (Edgar): how the socket client gets live events |
| Gabriela | Database, Prisma, catalog, lists, ratings, search       | Public API (Tiago): API keys and the rate limit           |
| Gabriel  | Infra, HTTPS, monitoring, backups, stats, notifications | User interaction (Edgar): friends and chat                |
| Tiago    | Auth, profiles, Public API, OAuth with 42               | Advanced search (Gabriela)                                |
| Edgar    | Real-time service, presence, friends, chat              | Monitoring (Gabriel)                                      |

For any screen, Bruna should be able to answer: which component it uses, where its data comes from (server component or route), and how its form is validated on both sides.

## 3. Practise the live change

Each member practises at least two small changes in their area, timed (under 5 minutes each), and then undoes them. Ideas:

| Area      | Change                                                                                                    |
| --------- | --------------------------------------------------------------------------------------------------------- |
| Frontend  | Change a component's colour or text through the design tokens; add a field to a form, with its validation |
| Backend   | Add a field to a route's answer; change a validation rule in `packages/shared`                            |
| Database  | Add a column with a migration (`make migrate name=...`)                                                   |
| Real-time | Send a new socket event, or change who receives one                                                       |
| Infra     | Change an alert threshold; add a value to `.env.example`                                                  |

## 4. Rehearsal

- [ ] One full run of [evaluation-demo.md](evaluation-demo.md) with the whole team, timed.
- [ ] Each member answers two questions about someone else's module.
- [ ] Each member does one live change from section 3.
- [ ] What went wrong becomes an issue or a note in this file.
