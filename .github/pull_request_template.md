Closes #

<!--
Title: same format as a commit message, e.g. `feat(tracking): add a movie to a list`.
With squash and merge, the title becomes the commit message on `main`.
Link the task, never the module issue. Related issues: `Refs #<number>`.
-->

## What
<!-- Short summary of the change. -->

## Why
<!-- The problem it solves or the requirement it covers. -->

## How to test
<!-- Steps the reviewer follows, and the expected result. -->
1.
2.

## Screenshots
<!-- For UI changes. Delete otherwise. -->

## Review
<!-- Tick one. See docs/planning/git_conventions.md, sections 5.4 and 5.5. -->
- [ ] **Visible in the app** (pages, forms, behaviour a user sees): reviewed by a teammate, then accepted by the Product Owner
- [ ] **Not visible in the app** (backend only, infrastructure, docs): reviewed by a teammate

## Definition of Done
<!-- Tick what applies. Write "n/a" next to an item that does not apply, with the reason. -->
- [ ] Validation on frontend and backend
- [ ] No errors or warnings in the Chrome console
- [ ] Responsive on phone, tablet and desktop
- [ ] No secrets in the code; `.env.example` updated if needed
- [ ] Works over HTTPS
- [ ] Commits and pull request title follow Conventional Commits
