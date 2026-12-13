# Frontend decisions (ADR log)

> Issue: #51 · Owner: Bruna (Frontend + PO) · Reviewed by: Gabriel (Tech Lead)
> Status of each decision: **Proposed** → **Accepted** after team review. Change the status and the date when it is approved.

Each decision follows the same format: context, decision, alternatives, consequences. Keep it short. If a decision changes later, do not delete it: add a new one that says "supersedes D-x".

---

## D-1 · Framework: Next.js (App Router) + TypeScript
**Status:** Accepted (module "Framework for frontend and backend") · **Date:** 2026-11-15

**Context.** The module requires one framework for both frontend and backend. Gabriela builds the backend with route handlers and Server Actions in the same app.

**Decision.** Next.js with the **App Router**, **TypeScript** and **ESLint**. Use the latest stable version at setup time and pin it in `package.json`.

**Consequences.**
- Pages are **Server Components** by default. Only interactive pieces (forms, toggles, socket listeners) are Client Components (`"use client"`).
- Protected routes are checked on the server (layout of the `(app)` route group) and in the request interceptor file. In recent Next.js versions this file is `proxy.ts` (previously `middleware.ts`): check which one the installed version uses.
- Shared TypeScript types and Zod schemas between front and back live in `packages/shared` and are imported from `@juno/shared` (ADR-0001), so `realtime` can use them too.

---

## D-2 · Styling: Tailwind CSS
**Status:** Proposed

**Context.** We need fast responsive layouts, one source of truth for colours and fonts, and a custom design system (bonus module).

**Decision.** **Tailwind CSS v4**, configured with our design tokens through CSS variables (`@theme` in `tokens.css`, see `design-tokens.md`).

**Alternatives.**
| Option | Why not |
|---|---|
| CSS Modules / plain CSS | Slower to build responsive screens alone; no utility scale |
| styled-components / Emotion | Runtime CSS-in-JS works badly with Server Components |
| Bootstrap | Strong default look, hard to make it look like our design |

**Consequences.**
- Rule: **no arbitrary colours** in pages (`bg-[#123456]`). Only token classes (`bg-surface`, `text-muted`...). This keeps the design system bonus valid.
- Class lists for variants handled with a small helper (D-4).

---

## D-3 · Components: our own, on top of headless primitives
**Status:** Proposed

**Context.** The bonus module asks for a **custom-made** design system with at least 10 reusable components. Some widgets (modal, dropdown, tabs, toast) are hard to make accessible from scratch.

**Decision.** We build **our own components** in `src/components/ui/`. For complex accessible widgets we use **Radix UI primitives** (unstyled: they only bring behaviour and accessibility, all the styling is ours).

**Alternatives.**
| Option | Why not |
|---|---|
| shadcn/ui | Components are copied ready-styled; an evaluator may not accept them as "custom-made" |
| MUI / Chakra / Mantine | Full styled kits: same problem, and heavy to restyle to our design |
| Everything from scratch | Accessibility of Dialog / Tabs / Dropdown takes too long for one person |

**Consequences.** Every component is documented on `/design-system` (bonus, Sprint 4). Radix packages are added one by one, only when needed.

---

## D-4 · Variants helper: class-variance-authority + tailwind-merge
**Status:** Proposed

**Decision.** `class-variance-authority` (cva) to declare variants (`variant`, `size`) and `tailwind-merge` + `clsx` in a `cn()` helper to merge classes.

**Consequences.** Every component has the same API style: `<Button variant="primary" size="md" />`.

---

## D-5 · Icons: lucide-react
**Status:** Proposed

**Context.** The design uses thin outline icons (sidebar, stat tiles, top bar).

**Decision.** `lucide-react`, stroke width 1.5, sizes 16 / 20 / 24 only.

**Alternatives.** Heroicons (smaller set), react-icons (mixes many styles, breaks consistency).

---

## D-6 · Forms and validation: react-hook-form + shared schemas
**Status:** Accepted · **Date:** 2026-11-28 · **Issues:** #36, #40 (aligned with auth D-2)

**Context.** The subject requires validation on both frontend and backend. Writing the rules twice creates bugs.

**Decision.** `react-hook-form` for form state. Validation with **Zod**, the same library as the backend (auth D-2). Schemas live in `packages/shared` and are imported from `@juno/shared` by the form and by the Server Action / route handler.

Validation errors (400) and conflicts (409, e.g. email already in use) use one message per field, so each form shows the error under its input with `setError`:

```json
{ "errors": { "email": "Invalid email", "password": "At least 8 characters" } }
```

**Consequences.** Error messages are written once, in English, in the schema.

---

## D-7 · Fonts: Fraunces (headings) + Inter (UI)
**Status:** Proposed

**Context.** The design pairs a high-contrast serif for titles ("Good evening, Maya.", "Movies") with a neutral sans for everything else.

**Decision.** **Fraunces** for display headings, **Inter** for UI text. Both loaded with `next/font/google` (self-hosted at build time: no request to Google from the browser, no layout shift).

**Alternative.** DM Serif Display (only one weight, less flexible).

---

## D-8 · Real time: socket.io-client in one React provider
**Status:** Proposed, **to align with Edgar**

**Decision.** One `SocketProvider` (React context) opened only when the user is logged in, through `wss://`. Components subscribe with a `useSocket()` hook and remove their listeners on unmount.

**To agree with Edgar:** the proposed [event names and payload types](../realtime/events.md)
(shared in `@juno/shared`) and how the session is sent on connection.

---

## D-9 · Charts (bonus): HTML/CSS, no library
**Status:** Accepted (#62, replaces "Recharts")

**Decision.** The stats page draws its charts with plain HTML and CSS (`components/features/stats-charts.tsx`): columns and horizontal bars, coloured with the tokens, rendered on the server. Recharts was proposed first.

**Why.** The page needs two simple chart shapes. Without a library there is no new dependency during the code freeze, no client JavaScript for the charts, and the accessibility is ours to control (a screen-reader table per column chart). Recharts stays the choice if a later chart needs tooltips, zoom or animation.

---

## D-10 · Interface language: English
**Status:** Proposed (PO decision, issue #55)

**Decision.** All interface text, code, commits and docs in English. No i18n library (multi-language module is out of scope).

---

## D-11 · Data in the frontend: mocks first (contract first)
**Status:** Proposed

**Context.** The frontend is built by one person and must not wait for every API.

**Decision.** At the start of each sprint, each owner publishes the shape of their data (example JSON or TypeScript type). The frontend builds against **mock data in `src/mocks/`**, behind small functions in `src/lib/api/`. When the real API is ready, only `src/lib/api/` changes.

---

## D-12 · Folder structure
**Status:** Proposed

```
src/
  app/
    (public)/            login, register, privacy, terms
    (app)/               protected routes
      page.tsx           Overview
      discover/          search
      activity/          friends' live feed
      lists/             my lists (4 tabs)
      movies/[id]/       movie page
      users/[username]/  profile
      friends/
      chat/
      settings/profile/
      stats/             (bonus)
    design-system/       (bonus)
    layout.tsx
  components/
    ui/                  design system components
    layout/              Sidebar, TopBar, Footer
    features/            MovieCard, ActivityItem, ChatWindow...
  lib/                   api/, socket/, utils (cn)
  mocks/
  types/                 frontend-only types (shared ones come from @juno/shared)
  styles/tokens.css
```

---

## Summary

| # | Topic | Choice | Status |
|---|---|---|---|
| D-1 | Framework | Next.js App Router + TypeScript | Accepted |
| D-2 | Styling | Tailwind CSS v4 + tokens | Proposed |
| D-3 | Components | Own components + Radix primitives | Proposed |
| D-4 | Variants | cva + tailwind-merge | Proposed |
| D-5 | Icons | lucide-react | Proposed |
| D-6 | Forms | react-hook-form + Zod schemas in `@juno/shared` | Accepted |
| D-7 | Fonts | Fraunces + Inter | Proposed |
| D-8 | Real time | socket.io-client provider | Proposed (Edgar) |
| D-9 | Charts | HTML/CSS, no library (#62) | Accepted |
| D-10 | Language | English | Proposed |
| D-11 | Data | Mocks first, contract first | Proposed |
| D-12 | Folders | See above | Proposed |
