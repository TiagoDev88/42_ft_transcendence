# Git Conventions

How the JUNO team uses Git, GitHub and GitHub Projects: branches, commits, pull requests, reviews, and how all of them connect to the tasks on our board.

> **Status:** draft for team approval. Once approved, this document closes the "Git conventions" mandatory sub-issue and is the reference for the evaluation.

---

## 1. The big picture

Every change follows the same path:

```
Task issue (#23)                   on the board, in "Ready"
   │
   ▼
Branch feat/23-prisma-schema       created from the task, based on main
   │
   ▼
Commits  feat(db): ...             Conventional Commits
   │
   ▼
Pull Request "Closes #23"          tested by a teammate; accepted by the PO if visible in the app
   │
   ▼
Squash and merge into main         issue #23 closes automatically
```

- **One task, one branch, one pull request.**
- **Nothing reaches `main` without a pull request tested by a teammate.** Changes visible in the app are also accepted by the Product Owner (section 5.5).

---

## 2. Branching model: GitHub Flow

- `main` always works and is always deployable. It is **protected**: changes reach it only through a reviewed pull request.
- Each task gets a **short-lived branch** created from the latest `main`.
- A branch lives as long as its task: **1 to 3 days**. Long branches drift from `main` and cause painful conflicts.
- After the merge, the branch is deleted.

The full step-by-step, from creating the branch to merging it, is in section 5.

**Why not Git Flow?** Git Flow adds `develop`, `release/*` and `hotfix/*` branches. It was designed for products that maintain several versions in production at once. JUNO has a single delivery (the evaluation) and about six weeks of development. The extra branches would only add merges and confusion, while the protected `main` and cross-testing already give us the safety net.

---

## 3. Branch names

```
<type>/<issue-number>-<short-description>
```

| Part | Rule |
|---|---|
| `type` | Same list as commit types (section 4.2) |
| `issue-number` | The **task** issue the branch works on |
| `short-description` | 2 to 5 words, lowercase, kebab-case |

Examples:

```
feat/23-prisma-schema
fix/41-login-email-validation
docs/12-er-diagram
build/8-postgres-docker-service
refactor/57-search-query-builder
```

The easiest way to create a branch with the right link to its task is described in section 5.1.

---

## 4. Commit messages: Conventional Commits

We follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/).

### 4.1 Structure

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

Rules from the specification:

- The **type** is required, followed by an optional **scope** in parentheses, an optional `!`, and a **colon and a space**.
- The **description** follows immediately and is a short summary of the change.
- The **body** is optional and starts **one blank line** after the description. It is free-form and may have several paragraphs.
- **Footers** are optional and start one blank line after the body. Each footer is a token, then `: ` or ` #`, then a value (for example `Refs #23` or `Reviewed-by: Bruna`). Tokens use `-` instead of spaces (`Co-authored-by`), except `BREAKING CHANGE`.

### 4.2 Types

The specification requires `feat` and `fix`. The other types come from the widely used `@commitlint/config-conventional` preset, which the specification itself points to.

| Type | Use it when the commit… | Example |
|---|---|---|
| `feat` | adds a feature for the user (**required by the spec**) | `feat(tracking): add title to a status list` |
| `fix` | fixes a bug (**required by the spec**) | `fix(auth): reject emails without a domain` |
| `docs` | changes documentation only | `docs(db): document composite unique constraints` |
| `style` | changes formatting only, no behaviour change | `style(ui): apply prettier to navbar` |
| `refactor` | changes code without fixing a bug or adding a feature | `refactor(search): extract query builder` |
| `perf` | improves performance | `perf(search): add index on title name` |
| `test` | adds or fixes tests | `test(api): cover api key revocation` |
| `build` | changes dependencies, Docker or the build | `build(infra): add postgres service to docker-compose` |
| `ci` | changes CI configuration | `ci: run lint on pull requests` |
| `chore` | does maintenance that fits no other type | `chore: update .env.example` |
| `revert` | reverts an earlier commit | `revert: feat(chat): add typing indicator` |

### 4.3 Scopes

A scope is a noun naming the part of the codebase that changed. It is optional, but use it whenever the change belongs to one area.

| Scope | Area |
|---|---|
| `db` | Prisma schema, migrations, seed |
| `auth` | Sign up, log in, sessions, OAuth |
| `users` | Profiles, avatars |
| `social` | Friends and friend requests |
| `chat` | Messages |
| `realtime` | Socket.io service, live feed, online status |
| `notifications` | Notification system |
| `search` | Advanced search |
| `api` | Public API |
| `catalog` | TMDB integration and local catalog |
| `tracking` | Lists, ratings |
| `ui` | Shared components, design system, layout |
| `stats` | Activity dashboard |
| `infra` | Docker, HTTPS proxy, environment |
| `monitoring` | Prometheus, Grafana, health checks |

### 4.4 Writing the description

- **English**, **imperative mood**: "add", not "added" or "adds". A good test: *"If applied, this commit will ___"*.
- **Lowercase**, no final period.
- First line **at most 72 characters**.
- Say **what** changed, not which file you touched.

| ❌ Avoid | ✅ Prefer |
|---|---|
| `fixed stuff` | `fix(auth): show error when password is too short` |
| `update schema.prisma` | `feat(db): add title rating model` |
| `WIP` | Commit when a small step works, with a real message |
| `feat: Added the chat, the friends list and fixed login.` | Three separate commits, one per change |

### 4.5 Body and footers

Use the body to explain **why**, when it is not obvious. Reference the task in a footer.

```
feat(db): add unique constraint on tracking

A user could add the same title to two lists at once.
The pair (userId, titleId) is now unique, so each title
has exactly one status per user.

Refs #23
```

When someone else helped with a commit, credit them so the history shows every member's contribution:

```
Co-authored-by: Name <email@example.com>
```

### 4.6 Breaking changes

A breaking change is one that forces other code to change (for example, renaming an API endpoint the frontend already uses). Mark it with `!` before the colon, a `BREAKING CHANGE:` footer, or both:

```
feat(api)!: rename list endpoints to /api/lists/{id}/items

BREAKING CHANGE: /api/items is removed. The frontend must use the new routes.
```

Announce breaking changes to the team in the chat as well.

### 4.7 Commit size

- **One logical change per commit.** If the description needs "and", it is probably two commits.
- Every commit should leave the project working (it builds and starts).

---

## 5. Creating a branch and merging it into `main`

The life of one task, from the first line of code to `main`. The example uses task **#23**.

### 5.1 Create the branch from the task

Always create the branch from the **task** (the sub-issue), never from the module issue.

1. Open task #23 on GitHub.
2. In the right sidebar, under **Development**, click **Create a branch**.
3. **Edit the suggested name** (for example `23-design-the-prisma-schema`) to follow our pattern: `feat/23-prisma-schema`.
4. Keep `main` as the source branch.
5. Under "What's next", choose **Checkout locally** and click **Create branch**.
6. Run the commands GitHub shows:
   ```bash
   git fetch origin
   git checkout feat/23-prisma-schema
   ```
7. On the board, move the card to **In Progress** and set yourself as **Assignee**.

The branch now appears in the task under **Development**, so the team can see that work has started and where.

> The branch is created on GitHub right away. It stays empty until your first push.

### 5.2 Work on the branch

- Commit small, working steps, following Conventional Commits (section 4).
- Keep the branch up to date with `main`, especially before opening the pull request:
  ```bash
  git switch main && git pull
  git switch feat/23-prisma-schema
  git merge main
  ```
- If `git merge main` reports conflicts, solve them on your branch, test again, and commit the result. Ask the author of the conflicting change if in doubt.

### 5.3 Open the pull request

Open it when **the task is finished and you have tested it yourself**.

1. Push your branch:
   ```bash
   git push
   ```
2. On GitHub, click **Compare & pull request** (or **Pull requests → New pull request**, base `main`, compare `feat/23-prisma-schema`).
3. **Title:** same format as a commit message:
   ```
   feat(db): add initial prisma schema
   ```
4. **Description:** the template in `.github/pull_request_template.md` fills it in. The first line links the task:
   ```markdown
   Closes #23

   ## What
   Short summary of the change.

   ## Why
   The problem it solves or the requirement it covers.

   ## How to test
   1. Steps the reviewer follows
   2. Expected result

   ## Screenshots
   (For UI changes. Delete otherwise.)

   ## Definition of Done
   - [ ] Validation on frontend and backend
   - [ ] No errors or warnings in the Chrome console
   - [ ] Responsive on phone, tablet and desktop
   - [ ] No secrets in the code; `.env.example` updated if needed
   - [ ] Works over HTTPS
   - [ ] Commits follow Conventional Commits
   ```
5. In the **Review** section of the description, tick whether the change is **visible in the app** (section 5.5).
6. In **Reviewers**, choose the teammate who will test it: any teammate except you, ideally the one the change affects (e.g. the Infra owner for Docker files).
7. On the board, move the card to **In Testing**.

If you want feedback before the task is finished, open the pull request as a **Draft**. A draft cannot be merged, and it tells the team it is not ready yet.

#### Linking the pull request to the task

GitHub closes issues automatically **out of the box**, with no setup. When a pull request description contains a **closing keyword** followed by an issue number, GitHub closes that issue the moment the pull request is merged into `main`. The board's built-in workflow "Item closed → Done" is on by default, so the card moves to **Done** at the same time.

So the first line of every pull request description is:

```markdown
Closes #23
```

- `Fixes #23` and `Resolves #23` work the same way.
- It only works when the pull request is merged into `main`.
- ⚠️ **Link the task, never the module issue.** A module issue (`[Module] ...`) only closes when all its tasks are done **and** its demo checklist works end to end. Close module issues manually.
- If the pull request is related to another issue without finishing it, write `Refs #12`. It creates a link but closes nothing.
- Forgot the keyword? Edit the description before merging. If the pull request is already merged, close the task by hand (**Close issue**).

#### Size

Small pull requests get reviewed quickly and well. Aim for under ~400 changed lines. If a task produces much more, it should have been split into smaller tasks.

### 5.4 Testing by a teammate (cross-testing)

A pull request is a request to merge a branch into `main`, and the place where a teammate checks it before it gets there. It shows the changes (**Files changed** tab), the conversation, the approval and the merge button.

One teammate tests each pull request. **Nobody approves their own pull request.**

The tester checks two things:

1. **The code**, in the **Files changed** tab: is it understandable, does it follow our conventions, is there anything that should not be there (secrets, debug logs, unrelated changes)? Questions and suggestions go as comments on the lines.
2. **The behaviour**, running the branch on their own computer:
   ```bash
   git fetch origin
   git checkout feat/23-prisma-schema
   docker compose up --build
   ```
   Then follow the **How to test** steps and the **Definition of Done** checklist in the description.

Then, in **Files changed → Review changes**, the tester either:

- **Approves**: "I tested it and it works", or
- **Requests changes**, with comments explaining what and why. The author fixes them on the same branch, pushes, and asks for a new review.

Comments are about the code, never the person. Prefer questions ("What happens if the list is empty?") to orders.

When the tester approves, the next step depends on the **Review** section of the description:

| The change is… | Examples | After the tester's approval |
|---|---|---|
| **Visible in the app** | A page, a form, a behaviour a user sees | The card moves to **In Acceptance**, and the author adds the Product Owner as a reviewer (section 5.5) |
| **Not visible in the app** | A backend-only route or service, infrastructure, documentation, refactoring | The author merges (section 5.6); the card goes to **Done** |

The rule depends on what the user sees, not on the commit type: a `feat(api)` for the Public API changes nothing on screen, so it needs no acceptance.

### 5.5 Acceptance by the Product Owner

**Only for changes visible in the app** (section 5.4). The tester checked the code and the technical side. The **Product Owner** checks that the result is what the product needs: a short functional test, a few minutes.

1. The PO runs the same branch (same commands as in 5.4) and tries the feature as a user would.
2. Then the PO either:
   - writes **"Accepted"** as a comment on the pull request, or
   - comments what does not match the expected behaviour. The author fixes it, and the card goes back to **In Testing** if the code changed significantly.

If the PO is the author of the pull request, another teammate does the acceptance.

### 5.6 Merge into `main`

#### The merge method: squash and merge

GitHub offers three ways to merge a pull request:

| Method | What reaches `main` |
|---|---|
| Create a merge commit | Every commit of the branch, plus one merge commit |
| **Squash and merge** ✅ | **One commit**, made of all the branch's commits |
| Rebase and merge | Every commit of the branch, replayed on top of `main` |

**We use squash and merge** (team decision, #134). Why:

- **One task, one commit on `main`.** It matches our rule "one task, one branch, one pull request". The history of `main` reads like the list of finished tasks, which is what the evaluators read.
- **Work-in-progress commits stay in the pull request.** Small steps, fixes after a review and `git merge main` commits are useful while working, but would be noise on `main`. They remain visible in the pull request.
- **Easy to undo.** If a task breaks something, one `git revert` of one commit removes the whole task.

What it changes for you:

- **The pull request title becomes the commit message on `main`**, followed by the pull request number, e.g. `build(db): set up prisma in apps/web (#156)`. So the **title must follow Conventional Commits** (section 4). Check it before clicking the merge button.
- GitHub shows the commit message before confirming the merge. Keep the title as the first line; the body may list the branch's commits or summarise the change.
- After a squash, Git no longer recognises your local branch as merged (its commits are not on `main`, only their combined copy). Delete it with `git branch -D` (step 4).
- Never keep working on a branch after it is merged. Start the next task from an up-to-date `main`.

#### Steps

1. Check that the pull request is approved by the tester, and accepted by the PO if the change is visible in the app.
2. Check that GitHub shows no conflicts (see below).
3. The **author** clicks **Squash and merge** and checks the commit message.
4. Click **Delete branch**, and delete your local copy:
   ```bash
   git switch main && git pull
   git branch -D feat/23-prisma-schema
   ```
   `-D` (capital) deletes a branch that Git does not see as merged, which is always the case after a squash. First confirm on GitHub that the pull request was merged.

#### When `main` changed after the approval

While a pull request waits, other pull requests may be merged into `main`. Two things can happen:

- **Conflicts:** the same lines were changed in both places. GitHub shows *"This branch has conflicts that must be resolved"* and blocks the merge button.
- **No conflicts, but `main` is newer:** Git can merge, but nobody has tested the two changes together.

In both cases, the **author** brings `main` into the branch, solves any conflicts, and tests again:

```bash
git switch main && git pull
git switch feat/23-prisma-schema
git merge main            # solve conflicts if Git reports any, then commit
docker compose up --build # test again
git push
```

If there were conflicts, ask the tester to look at the new commit and approve again. It is usually quick: only the conflict resolution is new. The PO only needs to check again if the behaviour changed.

To keep this rare:
- Update the branch with `main` **before** asking for a review.
- Merge soon after the approval.
- Keep pull requests small.
- Tell the team in the chat when you change shared files (configuration, shared components, the database schema).

### 5.7 After the merge

- Task #23 closes automatically because of `Closes #23`.
- Check the card is in **Done** on the board.
- If this was the last task of a module, check the module's demo checklist end to end before closing the module issue.

---

## 6. AI tools

- AI assistants **never push**, never open or merge pull requests, and never commit without the author's approval.
- The author reviews every AI-generated change and must be able to explain every line.

---

## 7. Cheat sheet

```bash
# Start task #23: create the branch from the issue (Development → Create a branch), then
git fetch origin
git checkout feat/23-prisma-schema

# Work
git add -p                                # review what you stage
git commit -m "feat(db): add tracking model" -m "Refs #23"

# Stay up to date
git switch main && git pull
git switch feat/23-prisma-schema && git merge main

# Finish
git push
# Open the PR: Conventional title, "Closes #23", request a reviewer,
# move the card to "In Testing"

# After the squash and merge
git switch main && git pull
git branch -D feat/23-prisma-schema
```
