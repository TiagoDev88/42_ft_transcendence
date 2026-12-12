# Shared components inventory

> Issue: #54 · Owner: Bruna · Status: **Proposed**
> Before building a new component, check this list. If it is not here, add it here first.

All components live in `src/components/ui/` (design system) or `src/components/features/` (built from ui components, specific to JUNO). They only use tokens (see `design-tokens.md`).

**Bonus target:** at least 10 reusable components, documented on `/design-system`. This list has 26.

**Design file:** [JUNO — movie tracking](https://claude.ai/artifact/7hVfzoGihMgjGDRnPe3tgA). "✅" means the component is drawn in at least one screen; "Components board" means it is drawn only on the canvas's Components artboard, not yet inside a screen.

---

## Design system (`components/ui/`)

| # | Component | Variants / props | Used in | In design? | Sprint |
|---|---|---|---|---|---|
| 1 | **Button** | `primary` (accent), `outline`, `ghost`, `danger` · `sm` `md` `lg` · `loading`, `disabled`, icon left | Everywhere ("Add movie", "Mark as watched", forms) | ✅ | 1 |
| 2 | **IconButton** | `ghost`, `outline` · `sm` `md` · required `aria-label` | Bell, menu, close, more | ✅ | 1 |
| 3 | **Input** | `text`, `email`, `password` · error state · with Label + error message | Forms (Log in, Settings: username "already taken") | ✅ | 1 |
| 4 | **SearchInput** | Search icon, shortcut hint, clear button | Top bar, Discover, lists | ✅ | 1 |
| 5 | **Textarea** | Counter of characters | Bio (Settings), chat | ✅ | 1 |
| 6 | **Select** | Single choice (Radix) | Filters, sorting (Discover, Lists, Friends) | ✅ | 1 |
| 7 | **Checkbox** | | Filters, accept Terms (Sign up) | ✅ | 1 |
| 8 | **Panel / Card** | `default`, `interactive` (hover) · header slot | Overview panels, profile | ✅ | 1 |
| 9 | **SectionHeader** | eyebrow, title (serif), optional action link ("Browse →") | All pages | ✅ | 1 |
| 10 | **StatusBadge** | `to_be_watched`, `watching`, `watched`, `dropped` (same names as the realtime contract) | MovieCard, movie page | ✅ | 1 |
| 11 | **Badge** | `neutral`, `accent` · count | Sidebar counts, unread | ✅ | 1 |
| 12 | **StatTile** | icon, value, label, optional sublabel | Overview, profile, stats | ✅ | 1 |
| 13 | **Avatar** | `sm` `md` `lg` · image or default avatar · optional OnlineDot | Sidebar, feed, friends, chat | ✅ | 1 |
| 14 | **OnlineDot** | `online`, `offline` | Avatar, friends, chat, profile | ✅ | 1 |
| 15 | **Spinner / Skeleton** | Skeleton shapes: line, card, poster | Loading states | ✅ Components board | 1 |
| 16 | **Modal (Dialog)** | title, description, actions (Radix) | Confirm remove friend, remove from lists | ✅ Components board | 1 |
| 17 | **Toast** | `success`, `error`, `info` | After every action | ✅ Components board | 1 |
| 18 | **EmptyState** | icon, title, text, optional action | Empty lists, no results, no requests (Friends) | ✅ | 1 |
| 19 | **Tabs** | URL-synced option (Radix) | My lists, profile, Log in / Sign up | ✅ | 2 |
| 20 | **StarRating** | read-only / interactive · keyboard (arrows) · clear | Movie page, MovieCard, ratings panel | ✅ | 2 |
| 21 | **ProgressBar / ProgressRing** | value, max, label | Stats, yearly goal | ✅ Components board | 4 |
| 22 | **Pagination** | page, total pages, URL-synced | Discover | ✅ | 3 |

## JUNO features (`components/features/`)

| # | Component | Built from | Used in | In design? | Sprint |
|---|---|---|---|---|---|
| 23 | **MovieCard** | Card, StatusBadge, StarRating | Overview rows, lists, Discover | ✅ | 2 |
| 24 | **ActivityItem** | Avatar, text, relative time | Activity page, Overview panel, profile | ✅ | 3 |
| 25 | **ChatBubble** | `mine` (accent), `theirs` · typing indicator | Chat | ✅ | 3 |
| 26 | **SidebarNavItem** | icon, label, count Badge, active state | Sidebar | ✅ | 1 |

Layout components (`components/layout/`, not counted): Sidebar, TopBar, Footer, PageContainer, MobileDrawer.

---

## Rules for every component
1. Typed props in TypeScript, variants with `cva`.
2. Accepts `className` for spacing only (not to change colours).
3. Keyboard accessible, visible focus, `aria-*` where needed.
4. No data fetching inside `ui/` components: they receive data by props.
5. One usage example in the `/design-system` page (bonus, Sprint 4).
