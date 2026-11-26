# Definition of Ready

> Issue: P2 · Owner: Bruna (Product Owner) · Status: **Proposed**
> A task can only move to **Ready** when every box below is checked. If one is missing, it stays in Refinement.

The **Definition of Done** already exists (PR template, `agile_kanban_guide.md` §6). This document is its counterpart for the start of a task.

---

## Functional Refinement → Technical Refinement
Owner: **Product Owner** (or the module owner, reviewed by the PO)

- [ ] **Title** says what the user gets, with a prefix: `UI:`, `API:`, `DB:`, `Infra:`, `PO:`, `Docs:`
- [ ] **Context:** why the task exists, in one or two sentences
- [ ] **Acceptance criteria** written as checkable boxes, from the user's point of view
- [ ] For screens: link to the design or to the section in `docs/frontend/screens.md`
- [ ] States covered where relevant: loading, empty, error, success
- [ ] **Parent** module issue set (or Mandatory / Product Base). Other modules it serves are mentioned
- [ ] Fields set: **Epic, Layer, List**

## Technical Refinement → Ready
Owner: **the developer who will do it**

- [ ] Technical approach written: routes, tables, components, events used
- [ ] **Dependencies** listed ("Depends on: …") and either done, or a **contract** exists (example JSON or TypeScript type) so the work can start with mocks
- [ ] **Estimate in hours** added. If more than 3 days of after-work time: split it
- [ ] **Sprint** field set
- [ ] Test steps known (what the reviewer will check in *In Testing*)

---

## Contract (for tasks that depend on someone else's API)

Paste this in the task, filled by the owner of the API:

```md
### Contract
- **Type:** route handler | Server Action | socket event
- **Name / path:** e.g. `POST /api/lists/{id}/items` or event `movie.rated`
- **Input:** { ... }
- **Output (success):** { ... }
- **Errors:** 400 validation { field, message } · 401 · 404 · 409 ...
- **Ready on:** date / sprint
```

---

## Good acceptance criteria

| ❌ Vague | ✅ Checkable |
|---|---|
| The form works | Submitting with an invalid email shows "Enter a valid email" under the field, without a page reload |
| The page is responsive | At 375px the sidebar is a drawer and the poster row scrolls horizontally |
| Chat is real-time | A message sent by A appears for B within 1 second, without reload |
| Handles errors | If the API fails, a toast "Could not save. Try again." appears and the toggle returns to its previous state |
