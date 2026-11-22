# Design tokens v0

Tokens are the named values (colours, fonts, sizes) that every component uses. If a colour changes, it changes here only. They are the base of the custom design system (bonus module).

**Rule:** pages and components use only token classes (`bg-surface`, `text-muted`, `rounded-lg`). No arbitrary values (`bg-[#151516]`, `text-[13px]`).

---

## Colours

Values sampled from the design and adjusted where contrast was too low. Contrast ratios follow WCAG: **4.5:1** minimum for normal text, **3:1** for large text and icons.

### Neutrals
| Token | Value | Use |
|---|---|---|
| `bg` | `#0B0B0C` | Page background |
| `surface` | `#151516` | Cards, panels, sidebar |
| `surface-alt` | `#101011` | Inputs, subtle sections |
| `surface-raised` | `#1C1C1E` | Hover, active nav item, modal |
| `border` | `#1F1F21` | Card and panel borders |
| `border-strong` | `#2A2A2D` | Inputs, dividers that must be visible |

### Text
| Token | Value | On `bg` | On `surface` | Use |
|---|---|---|---|---|
| `text` | `#F5F5F5` | 18.0:1 | 16.7:1 | Main text, titles |
| `text-muted` | `#A09E99` | 7.3:1 | 6.8:1 | Secondary text, descriptions |
| `text-subtle` | `#888682` | 5.4:1 | 5.0:1 | Meta: year, runtime, timestamps |

> The darker grey of the design (`#7F7D7A`) gave only 4.45:1 on `surface`, below the minimum. It was lightened to `#888682`.

### Accent
| Token | Value | Contrast | Use |
|---|---|---|---|
| `accent` | `#D39B5B` | 8.1:1 on `bg` | Primary button, eyebrow, links, active state, focus ring |
| `accent-hover` | `#DDAA6E` | | Hover of the primary button |
| `accent-fg` | `#0B0B0C` | 8.1:1 on `accent` | Text on amber buttons |
| `accent-muted` | `#2C2117` | `accent` on it: 6.4:1 | Amber-tinted backgrounds (Watching badge, selected) |

### Feedback
| Token | Value | Use |
|---|---|---|
| `success` / `success-muted` | `#7FA887` / `#1A231C` | Watched badge, success toast (6.0:1) |
| `danger` / `danger-muted` | `#EC5D62` / `#2A1314` | Errors, Dropped badge, destructive buttons (5.3:1) |
| `warning` | `#E5B045` | Warnings |

### List status (StatusBadge)
| List | Design label (old) | Text | Background |
|---|---|---|---|
| To be watched | Planned | `text-muted` | `surface-raised` |
| Watching | In progress | `accent` | `accent-muted` |
| Watched | Completed | `success` | `success-muted` |
| Dropped | (new) | `danger` | `danger-muted` |

Status is never shown by colour alone: the badge always has its text label (and an icon if useful).

---

## Typography

| Role | Font | Where |
|---|---|---|
| Display | **Fraunces** (serif) | Greeting, page titles, section titles, movie title on the movie page |
| UI | **Inter** (sans) | Everything else: body, buttons, nav, forms, badges |

Loaded with `next/font/google` in the root layout, exposed as `--font-fraunces` and `--font-inter`.

### Scale
| Token | Size | Font | Example |
|---|---|---|---|
| `text-3xl` | 40px | Display | "Good evening, Maya." |
| `text-2xl` | 32px | Display | Page title |
| `text-xl` | 24px | Display | Section title ("Movies", "Recent activity") |
| `text-lg` | 20px | UI | Card title, stat number |
| `text-base` | 16px | UI | Body |
| `text-sm` | 14px | UI | Nav items, secondary text |
| `text-xs` | 12px | UI | Badges, captions, eyebrow |

**Eyebrow** (`eyebrow` utility): 12px, uppercase, letter spacing 0.12em, amber, weight 600. Always above a serif section title.

On mobile, `text-3xl` and `text-2xl` step down one level.

---

## Spacing

Tailwind's default 4px scale (`p-1` = 4px, `p-4` = 16px...). Conventions:
- Card padding: 16px (`p-4`) on mobile, 20px (`p-5`) on desktop
- Gap between cards in a row: 16px
- Gap between page sections: 40px (`space-y-10`)
- Page side padding: 16px mobile, 32px desktop

## Radius
| Token | Value | Use |
|---|---|---|
| `rounded-sm` | 6px | Badges, inputs |
| `rounded-md` | 10px | Buttons, posters |
| `rounded-lg` | 14px | Cards, panels |
| `rounded-full` | — | Avatars, pills, icon buttons |

## Breakpoints
Tailwind defaults. We test at **375px** (phone), **768px** (tablet, `md`), **1280px** (desktop, `xl`).
- Below `md`: sidebar becomes a drawer, panels stack, rows of posters scroll horizontally.

## Focus
Every interactive element shows a 2px amber outline on keyboard focus (`:focus-visible`).

