# 🔄 Agile and Kanban Guide (ft_transcendence · JUNO)

This document is our survival manual for working in GitHub Projects. If you are unsure how to create, move or close a task, start here.

---

## 1. The basics: what is Kanban?

Kanban is a visual way to manage work. Instead of one endless task list, we use a **board** with columns. Each task (an *issue*) is a card that travels from the left (*Functional Refinement*) to the right (*Done*). The goal is to keep work flowing without bottlenecks.

We work in **weekly Sprints**, from **Sprint 0 to Sprint 5**. Every Sprint has one clear goal, and its tasks are planned in advance.

| Sprint | Dates | Goal |
|---|---|---|
| **Sprint 0** | 9 Nov – 15 Nov | Exploration and organization |
| **Sprint 1** | 16 Nov – 22 Nov | Complete the 14 MVP points and all mandatory requirements |
| **Sprint 2** | 23 Nov – 29 Nov | (same goal) |
| **Sprint 3** | 30 Nov – 6 Dec | (same goal). Checkpoint on 6 Dec: all 14 points demonstrable. One team member is absent from 2 to 5 Dec: reassign their tasks at the Sprint 3 planning |
| **Sprint 4** | 7 Dec – 13 Dec | The 5 BONUS points (only after the checkpoint) |
| **Sprint 5** | 14 Dec – 20 Dec | 🛑 Code freeze: review, cross-testing and defense rehearsal only |

---

## 2. The team and the roles

The subject requires the roles to be assigned and documented in the README. These are ours:

| Member | Role | Epic |
|---|---|---|
| **Gabriela** | Project Manager / Scrum Master + Developer | Core Backend & Data |
| **Bruna** | Product Owner + Developer | Frontend & UX/UI |
| **Tiago** | Developer | Identity & Security |
| **Edgar** | Developer | Real-Time Social Hub |
| **Gabriel** | Tech Lead / Architect + Developer | Infra, DevOps & Analytics |

All team members are developers, and every member must be able to explain the whole project during the evaluation.

- **Product Owner (Bruna):** product vision, backlog, functional decisions, validates completed work.
- **Project Manager (Gabriela):** meetings, progress and deadlines, risks and blockers, owns the GitHub Project.
- **Tech Lead (Gabriel):** technical architecture, stack decisions, code quality, reviews critical changes.

---

## 3. The Epics

An **Epic** is the group of modules that one team member is responsible for. That person answers for the whole epic.

| Epic | Owner |
|---|---|
| **Core Backend & Data** | Gabriela |
| **Identity & Security** | Tiago |
| **Real-Time Social Hub** | Edgar |
| **Frontend & UX/UI** | Bruna |
| **Infra, DevOps & Analytics** | Gabriel |
| **Transversal** | Whole team (mandatory requirements, README, Git conventions) |

The full list of modules per epic is in `modules_per_epic.md`.

**Important:** the owner is responsible for the module, but a module often needs work from more than one person. For example, the chat module belongs to Edgar (backend and sockets), but its screens are built by Bruna. In that case:

- the task's **Epic** is the module owner's epic (Real-Time Social Hub);
- the task's **Assignee** is whoever does the work (Bruna);
- the task's **Layer** says what kind of work it is (`front`, `back` or `infra`).

---

## 4. How issues are organized

```
Module issue (label: module)           e.g. [Module] User interaction, 2 pts
 └─ Task sub-issues (label: task)      e.g. "UI: chat window"

Mandatory Requirements (parent)        subject requirements that no module covers
 └─ Sub-issues                         e.g. "HTTPS on every backend connection"

Product Base (parent)                  JUNO core: catalog, lists, episodes, ratings
 └─ Tasks
```

- **Module issues** carry the points, the subject's criteria copied as a checklist, and a demo script for the evaluation. A module only closes when **all** its tasks are Done **and** the checklist works end to end. A module that is incomplete at the evaluation is worth 0 points.
- **Tasks** are what move across the board. A good task is something one person finishes in **1 to 3 days** of after-work time. If it is bigger, split it.
- A task that serves several modules gets **one** parent module; mention the others in its description.
- Tasks and issues should always be linked to an Epic.

### Project fields

| Field | Type | Values |
|---|---|---|
| **Status** | Single select | The 8 columns of section 5 |
| **Epic** | Single select | The 6 epics of section 3 |
| **Layer** | Single select | front · back · infra |
| **List** | Single select | MVP · BONUS · Product base · Mandatory |
| **Points** | Number | Used on module issues |
| **Sprint** | Iteration | Sprint 0 to Sprint 5 (1 week each) |

The **Sprint** field is filled on tasks, not on module issues, because a module spans several sprints.

---

## 5. The workflow (the life of a task)

This is our assembly line. A card can only move to the next column when it meets the rules.

1. **Functional Refinement:** "What are we going to do?" The task is still an idea. Here we write the business rules and what the user should see and do.
2. **Technical Refinement:** "How are we going to do it?" The responsible developer defines the technical approach (API routes, tables to use, etc.) before writing code.
3. **Ready:** The task is fully detailed, has an estimate in hours, and is ready to be picked up. *(This is what lives in our Backlog.)*
4. **In Progress:** The code is being written. Set yourself as **Assignee** first.
5. **Blocked:** Use this if you cannot move forward (e.g. a Docker error, or you need a teammate's API to be ready). Tell the team in the chat.
6. **In Testing:** The code is ready. **You have already tested your own work thoroughly.** Write the test steps in the issue and assign the card to a teammate to review and test. **Nobody validates their own code.**
7. **In Acceptance:** The teammate tested and validated it. The Product Owner confirms the behaviour matches what was expected. Waiting only for the Pull Request to be merged into `main`.
8. **Done:** Code integrated into `main`, working and delivered.

> **Rule:** no task is merged into `main` without a teammate's validation.

---

## 6. Golden rules

1. **No ghosting.** If you start working on a task, move it to *In Progress* and set yourself as *Assignee*. If the team does not know what you are doing, we will duplicate code.
2. **Cross-testing.** Everyone tests their own work thoroughly. Then a different person validates it before it is merged. Never move your own card to *Done*.
3. **Small PRs.** Do not do a task that takes two weeks to review. Keep issues small, focused and easy to test.
4. **Definition of Done.** Every PR uses the template in `.github/pull_request_template.md`. It checks the subject's continuous requirements: validation in frontend and backend, zero console errors, responsive screens, no secrets in code, HTTPS, clear commits.
5. **Link your PR.** Write `Closes #<issue number>` in the PR description, and only close an issue when its PR is merged.
6. **`main` is protected.** Changes go in through a Pull Request approved by at least one teammate.
7. **Contract first.** At the start of each Sprint, each owner publishes the endpoints and events they will deliver, so the frontend can be built against mock data until the real API exists.
8. **One owner for the database schema.** Only Gabriela edits `schema.prisma`. Everyone else proposes changes through a PR or a task assigned to her.

---

## 7. How to use the board (the Views)

To avoid seeing 50 cards at once, our GitHub Project has different views at the top:

- **Backlog:** a table of tasks that have not started yet, grouped by Epic and ordered by Sprint. Use it to plan.
- **Current Sprint:** the board with this week's tasks. **This is where you will spend 90% of your time.**
- **Modules:** a table of module issues grouped by Epic, with points and progress. Used to track the 14 + 5 points.
- **My Items:** shows ONLY the cards assigned to you. Ideal when you open GitHub and just want to focus on your own work.
- **Roadmap** *(optional)*: the timeline by Sprint.

---

## 8. Using AI

The subject asks us to use AI to reduce repetitive tasks, but only with content we **fully understand and can take responsibility for**. At the evaluation, any of us may be asked to explain code or even make a small live change.

- Reflect on the problem before prompting, and check and test everything AI generates.
- Review AI-assisted work with a teammate.
- The README must describe **how AI was used, for which tasks and which parts of the project**. Keep short notes as we go, so this is easy to write at the end.
