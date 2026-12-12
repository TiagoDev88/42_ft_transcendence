# Design tokens v1

> Issue: #52 · Owner: Bruna · Code: the tokens become `src/styles/tokens.css` (Tailwind CSS v4 `@theme`) in the Next.js setup task
> Source: the JUNO design canvas (10 screens: Overview, Discover, Movie, My lists, Activity, Friends, Messages, Profile, Settings, Log in). Status: **Proposed**

Tokens are the named values (colours, fonts, sizes) that every component uses. If a value changes, it changes here only. They are the base of the custom design system (bonus module).

**Rule:** pages and components use only token classes (`bg-surface`, `text-muted`, `rounded-lg`). No arbitrary values (`bg-[#151516]`, `text-[13px]`).

## What changed from v0

| Change | Why |
|---|---|
| New `text-body` `#D9D7D2` | The design uses it for long reading text (synopsis, bio) |
| New `icon-off` `#6B6863` | The design used `#4A4845` for the empty star and the offline dot: 2.2:1, below the 3:1 WCAG needs for UI parts. Lightened to pass on every surface |
| New poster tokens (border, text, badge background) | Text and badges drawn on top of posters |
| Type scale rebuilt: 11 → 48 px, 13 px is the default UI size | The design's real sizes (13 px is the most used) |
| Headings in Fraunces **600** (was 500) | What the design uses |
| Line heights and letter spacing as tokens | 1.1 headings, 1.45 UI, 1.6 reading |
| Control heights, avatar sizes, poster grid | Repeated sizes in the design |
| Shadows: poster, overlay, "Live" halo | The 3 shadows the design uses |
| Layout: sidebar 232 px, reading width 720 px, form width 400 px | Repeated widths |

---

## Colours

Contrast follows WCAG 2.1 AA: **4.5:1** for normal text, **3:1** for large text and for UI parts (icons, borders that carry meaning).

### Neutrals
| Token | Value | Use |
|---|---|---|
| `bg` | `#0B0B0C` | Page background |
| `surface` | `#151516` | Cards, panels, search fields |
| `surface-alt` | `#101011` | Sidebar, form inputs |
| `surface-raised` | `#1C1C1E` | Hover, active nav item, selected tab, chips |
| `border` | `#1F1F21` | Dividers of cards, sidebar, footer |
| `border-strong` | `#2A2A2D` | Inputs, outline buttons, segmented controls |

### Text
| Token | Value | On `bg` | On `surface` | Use |
|---|---|---|---|---|
| `text` | `#F5F5F5` | 18.0:1 | 16.7:1 | Titles, main text |
| `text-body` | `#D9D7D2` | 13.7:1 | 12.7:1 | Long reading text: synopsis, bio, policies |
| `text-muted` | `#A09E99` | 7.3:1 | 6.8:1 | Secondary text, inactive nav and tabs |
| `text-subtle` | `#888682` | 5.4:1 | 5.0:1 | Meta: year, runtime, timestamps, counts |

### Icons and non-text UI
| Token | Value | Contrast | Use |
|---|---|---|---|
| `icon-off` | `#6B6863` | 3.6 / 3.3 / 3.1:1 on bg / surface / raised | Empty star outline, offline dot, inactive icons |

### Accent
| Token | Value | Use |
|---|---|---|
| `accent` | `#5A9FD9` | Primary buttons, eyebrow, links, active tab underline, focus ring (6.9:1 on bg). A shade darker than the eyes of the logo (`#8EC3EE`), so it does not look like the white text |
| `accent-hover` | `#74B0E3` | Hover of links and primary buttons |
| `accent-fg` | `#0B0B0C` | Text and icons on blue (6.9:1) |
| `accent-muted` | `#15212B` | Blue-tinted backgrounds: Watching badge, count chips, active filter (5.8:1 with `accent`) |

### Feedback
| Token | Value | Use |
|---|---|---|
| `success` / `success-muted` | `#7FA887` / `#1A231C` | Watched, online dot, "Live · connected", success toast |
| `danger` / `danger-muted` | `#EC5D62` / `#2A1314` | Field errors, Dropped, Revoke, destructive buttons |
| `warning` | `#E5B045` | Rate limit warnings (Developer API) |

### List status
| List | Text | Background | Icon |
|---|---|---|---|
| To be watched | `text-muted` | `surface-raised` | bookmark |
| Watching | `accent` | `accent-muted` | play circle |
| Watched | `success` | `success-muted` | check circle |
| Dropped | `danger` | `danger-muted` | x circle |

The badge always shows the label (and a dot or icon): status is never told by colour alone.
Token names follow the list names in the database and the realtime contract: `status-to-be-watched`, `status-watching`, `status-watched`, `status-dropped`, each with a `-bg` pair.

### Overlay
`overlay` (`rgb(0 0 0 / 0.6)`): behind modals and the mobile menu drawer.

### On posters
| Token | Value | Use |
|---|---|---|
| `poster-border` | `rgb(255 255 255 / 0.06)` | 1 px border so dark posters separate from the page |
| `poster-text` | `rgb(245 245 245 / 0.9)` | Title written on a placeholder poster |
| `poster-badge-bg` | `rgb(28 28 30 / 0.92)` | Neutral badge on top of a poster |

> The coloured gradients in the design's posters are **placeholders**. In the app, posters are real TMDB images; while one loads, show a `surface-raised` skeleton.

---

## Typography

| Role | Font | Weight | Where |
|---|---|---|---|
| Display | **Fraunces** | 600 | Greeting, page titles, section titles, card titles, movie title |
| UI | **Inter** | 400 / 500 / 600 | Everything else |

Loaded with `next/font/google`, exposed as `--font-fraunces` and `--font-inter`.

### Scale
| Token | Size | Font | Use in the design |
|---|---|---|---|
| `text-5xl` | 48 px | Display | Greeting "Good evening, Maya.", movie title |
| `text-4xl` | 40 px | Display | Page titles (h1): Discover, My lists, Friends… |
| `text-3xl` | 32 px | Display | Stat numbers, "Welcome back" |
| `text-2xl` | 24 px | Display | Section titles (h2) |
| `text-xl` | 20 px | Display | h3, panel titles |
| `text-lg` | 18 px | Display | Card titles ("Add a movie"), poster titles |
| `text-md` | 16 px | UI | Long reading text, search field |
| `text-base` | 14 px | UI | Body, form fields, nav items |
| `text-sm` | 13 px | UI | **Default UI size**: buttons, filters, rows |
| `text-xs` | 12 px | UI | Eyebrow, captions, meta, chips |
| `text-2xs` | 11 px | UI | Overline (sidebar group label), badges on posters |

On mobile, `text-5xl` → 40 px and `text-4xl` → 32 px.

| Token | Value | Use |
|---|---|---|
| `leading-tight` | 1.1 | Serif headings, poster titles |
| `leading-snug` | 1.45 | UI text on several lines |
| `leading-relaxed` | 1.6 | Synopsis, bio, Privacy Policy, Terms |
| `tracking-eyebrow` | 0.12em | Eyebrow and label-overline |

**Eyebrow** (`eyebrow` utility): 12 px, uppercase, 0.12em, accent blue, 600, above a serif section title.
**Label overline** (`label-overline` utility; not `overline`, which is a built-in Tailwind class): 11 px, uppercase, 0.12em, `text-subtle`, 600, sidebar group labels.

---

## Sizes

### Radius
| Token | Value | Use |
|---|---|---|
| `rounded-sm` | 6 px | Inputs, badges |
| `rounded-md` | 10 px | Buttons, nav items, posters, selects, small cards |
| `rounded-lg` | 14 px | Cards, panels, segmented-control container |
| `rounded-full` | — | Avatars, top-bar buttons, count chips, dots |

> Nested corners: inner radius = outer radius − padding. The design's segmented control (12 px outside, 9 px inside) becomes 14 px outside with 4 px padding and 10 px inside.

### Controls
| Size | Height | Use |
|---|---|---|
| `--control-sm` | 34 px | "Move to…" select, small icon buttons |
| `--control-md` | 40 px | Default buttons, top bar, filters, selects |
| `--control-lg` | 46 px | Auth forms, list tabs, primary CTA |

> The design also has 36, 38, 42, 44 and 48 px controls: build them as one of the three sizes.
> On phones, prefer `--control-lg` for main actions so touch targets get close to 44 px.

### Avatars
`xs` 32 · `sm` 36 · `md` 40 · `lg` 48 · `xl` 80 · `2xl` 112 px. Initials on `accent-muted` with `accent` text when there is no photo. Online dot: 10 px, `success`, 2 px border in the colour behind it.

### Spacing
Tailwind's 4 px scale. Most used in the design: gaps of 2, 4, 6, 8, 10, 12, 16, 20 px.
- Card padding: 16 px (20 px on large panels)
- Main content padding: 22 px top, 40 px sides (16 px sides on mobile) → round to 24 / 40
- Gap between page sections: 28–32 px
- Poster grid: `repeat(auto-fill, minmax(170px, 1fr))`, gaps 28 px rows × 16 px columns

### Shadows
| Token | Value | Use |
|---|---|---|
| `shadow-poster` | `0 12px 32px rgb(0 0 0 / 0.5)` | Posters in the hero and the log in collage |
| `shadow-overlay` | `0 12px 32px rgb(0 0 0 / 0.6)` | Modals, dropdowns, toasts |
| `shadow-online` | `0 0 0 4px rgb(127 168 135 / 0.2)` | Halo around the "Live" dot |

### Layout
| Token | Value | Use |
|---|---|---|
| `--spacing-sidebar` | 232 px | Sidebar width (drawer below 768 px) |
| `--container-reading` | 720 px | Synopsis, Privacy Policy, Terms |
| `--container-form` | 400 px | Log in / Sign up form |

Breakpoints: Tailwind defaults. Tested at **375**, **768** and **1280** px.

### Focus
Every interactive element: 2 px accent outline, 2 px offset, on `:focus-visible`.

---

## Open points
- [ ] **Input borders.** `border-strong` (`#2A2A2D`) is only 1.3:1 against the input background. WCAG 1.4.11 asks 3:1 for the outline of a form field, unless the field is identifiable another way (here: a visible label above it and a different background). Decide as a team: keep it (lighter look), or use `icon-off` for input borders (clearer, more accessible).
- [ ] Update the design canvas to `icon-off` for the empty star and the offline dot.
- [ ] Confirm Fraunces at weight 600 for all headings.
- [ ] Light theme: **not planned**.
