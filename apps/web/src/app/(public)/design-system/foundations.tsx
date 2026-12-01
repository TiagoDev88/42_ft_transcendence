"use client";

import {
  Activity,
  ArrowRight,
  Bell,
  Bookmark,
  Calendar,
  Check,
  CircleAlert,
  CircleCheck,
  CircleOff,
  CirclePlay,
  Clapperboard,
  Clock,
  Compass,
  Eye,
  Film,
  Info,
  LayoutGrid,
  ListPlus,
  LoaderCircle,
  Menu,
  MessageCircle,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  TriangleAlert,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useSyncExternalStore } from "react";

const noop = () => () => {};

// Reads the token's real value from the page, so this page can never show a
// value that differs from tokens.css.
function TokenValue({ name }: { name: string }) {
  const value = useSyncExternalStore(
    noop,
    () => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim(),
    () => "",
  );
  return <code className="text-xs text-text-subtle">{value}</code>;
}

// Class names are written out in full so Tailwind generates them.
type Swatch = { token: string; className: string; use: string };

const colourGroups: { title: string; rule: string; swatches: Swatch[] }[] = [
  {
    title: "Surfaces and borders",
    rule: "Dark layers, from the page background up to raised elements. Borders stay subtle.",
    swatches: [
      { token: "bg", className: "bg-bg", use: "Page background" },
      { token: "surface-alt", className: "bg-surface-alt", use: "Sidebar, form fields" },
      { token: "surface", className: "bg-surface", use: "Cards, panels" },
      { token: "surface-raised", className: "bg-surface-raised", use: "Hover, active item, chips" },
      { token: "border", className: "bg-border", use: "Card and section dividers" },
      { token: "border-strong", className: "bg-border-strong", use: "Inputs, buttons" },
    ],
  },
  {
    title: "Text and icons",
    rule: "Four text levels, all at least 4.5:1 on the background. icon-off is for non-text shapes only.",
    swatches: [
      { token: "text", className: "bg-text", use: "Titles, main text" },
      { token: "text-body", className: "bg-text-body", use: "Long reading text" },
      { token: "text-muted", className: "bg-text-muted", use: "Secondary text" },
      { token: "text-subtle", className: "bg-text-subtle", use: "Meta: year, time" },
      { token: "icon-off", className: "bg-icon-off", use: "Empty star, offline dot" },
    ],
  },
  {
    title: "Accent",
    rule: "Amber marks the main action and where you are. One primary action per area.",
    swatches: [
      { token: "accent", className: "bg-accent", use: "Primary button, links, focus" },
      { token: "accent-hover", className: "bg-accent-hover", use: "Hover on amber" },
      { token: "accent-muted", className: "bg-accent-muted", use: "Amber-tinted backgrounds" },
      { token: "accent-fg", className: "bg-accent-fg", use: "Text on amber" },
    ],
  },
  {
    title: "Feedback",
    rule: "Always with words or an icon: colour is never the only signal.",
    swatches: [
      { token: "success", className: "bg-success", use: "Watched, online, success" },
      { token: "success-muted", className: "bg-success-muted", use: "Success background" },
      { token: "danger", className: "bg-danger", use: "Errors, Dropped, delete" },
      { token: "danger-muted", className: "bg-danger-muted", use: "Danger background" },
      { token: "warning", className: "bg-warning", use: "Rate limit warnings" },
      { token: "overlay", className: "bg-overlay", use: "Behind modals and drawer" },
    ],
  },
  {
    title: "Lists",
    rule: "One colour per list, the same names as the database: to_be_watched, watching, watched, dropped.",
    swatches: [
      { token: "status-to-be-watched", className: "bg-status-to-be-watched", use: "To be watched" },
      { token: "status-watching", className: "bg-status-watching", use: "Watching" },
      { token: "status-watched", className: "bg-status-watched", use: "Watched" },
      { token: "status-dropped", className: "bg-status-dropped", use: "Dropped" },
    ],
  },
];

const typeScale: { token: string; className: string; px: number; font: "Display" | "UI"; use: string }[] = [
  { token: "text-5xl", className: "font-display text-5xl font-semibold leading-tight", px: 48, font: "Display", use: "Greeting, movie title" },
  { token: "text-4xl", className: "font-display text-4xl font-semibold leading-tight", px: 40, font: "Display", use: "Page titles (h1)" },
  { token: "text-3xl", className: "font-display text-3xl font-semibold leading-tight", px: 32, font: "Display", use: "Stat numbers" },
  { token: "text-2xl", className: "font-display text-2xl font-semibold leading-tight", px: 24, font: "Display", use: "Section titles (h2)" },
  { token: "text-xl", className: "font-display text-xl font-semibold leading-tight", px: 20, font: "Display", use: "Panel titles (h3)" },
  { token: "text-lg", className: "font-display text-lg font-semibold leading-tight", px: 18, font: "Display", use: "Card titles" },
  { token: "text-md", className: "text-md", px: 16, font: "UI", use: "Long reading text, search" },
  { token: "text-base", className: "text-base", px: 14, font: "UI", use: "Body, form fields, nav" },
  { token: "text-sm", className: "text-sm", px: 13, font: "UI", use: "Default UI: buttons, rows" },
  { token: "text-xs", className: "text-xs", px: 12, font: "UI", use: "Captions, meta, chips" },
  { token: "text-2xs", className: "text-2xs", px: 11, font: "UI", use: "Badges on posters" },
];

const radii = [
  { token: "rounded-sm", className: "rounded-sm", px: "6 px", use: "Inputs, badges" },
  { token: "rounded-md", className: "rounded-md", px: "10 px", use: "Buttons, posters, selects" },
  { token: "rounded-lg", className: "rounded-lg", px: "14 px", use: "Cards, panels" },
  { token: "rounded-full", className: "rounded-full", px: "full", use: "Avatars, pills, dots" },
];

const shadows = [
  { token: "shadow-poster", className: "shadow-poster", use: "Posters in the hero" },
  { token: "shadow-overlay", className: "shadow-overlay", use: "Modals, menus, toasts" },
];

const icons: { name: string; icon: LucideIcon }[] = [
  { name: "LayoutGrid", icon: LayoutGrid },
  { name: "Compass", icon: Compass },
  { name: "Activity", icon: Activity },
  { name: "Users", icon: Users },
  { name: "MessageCircle", icon: MessageCircle },
  { name: "CirclePlay", icon: CirclePlay },
  { name: "Bookmark", icon: Bookmark },
  { name: "CircleCheck", icon: CircleCheck },
  { name: "CircleOff", icon: CircleOff },
  { name: "Search", icon: Search },
  { name: "Bell", icon: Bell },
  { name: "Plus", icon: Plus },
  { name: "Menu", icon: Menu },
  { name: "X", icon: X },
  { name: "Calendar", icon: Calendar },
  { name: "SlidersHorizontal", icon: SlidersHorizontal },
  { name: "ArrowRight", icon: ArrowRight },
  { name: "Check", icon: Check },
  { name: "Star", icon: Star },
  { name: "Film", icon: Film },
  { name: "Clapperboard", icon: Clapperboard },
  { name: "Eye", icon: Eye },
  { name: "Clock", icon: Clock },
  { name: "ListPlus", icon: ListPlus },
  { name: "Trash2", icon: Trash2 },
  { name: "Info", icon: Info },
  { name: "CircleAlert", icon: CircleAlert },
  { name: "TriangleAlert", icon: TriangleAlert },
  { name: "LoaderCircle", icon: LoaderCircle },
];

function Block({ title, rule, children }: { title: string; rule: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-xl">{title}</h3>
        <p className="text-sm leading-snug text-text-muted">{rule}</p>
      </div>
      {children}
    </section>
  );
}

export function Colours() {
  return (
    <div className="flex flex-col gap-6">
      {colourGroups.map((group) => (
        <Block key={group.title} title={group.title} rule={group.rule}>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {group.swatches.map((s) => (
              <li key={s.token} className="flex flex-col gap-2">
                <span aria-hidden="true" className={`h-16 rounded-md border border-border-strong ${s.className}`} />
                <span className="flex flex-col gap-0.5">
                  <code className="text-sm font-medium text-text">{s.token}</code>
                  <TokenValue name={`color-${s.token}`} />
                  <span className="text-xs leading-snug text-text-muted">{s.use}</span>
                </span>
              </li>
            ))}
          </ul>
        </Block>
      ))}
    </div>
  );
}

export function Typography() {
  return (
    <div className="flex flex-col gap-6">
      <Block
        title="Fonts"
        rule="Fraunces (serif) for titles and big numbers; Inter for everything else. Both self-hosted with next/font."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1 rounded-md bg-surface-raised p-4">
            <span className="font-display text-3xl font-semibold">Fraunces</span>
            <code className="text-xs text-text-subtle">font-display · 600</code>
          </div>
          <div className="flex flex-col gap-1 rounded-md bg-surface-raised p-4">
            <span className="text-3xl font-semibold">Inter</span>
            <code className="text-xs text-text-subtle">font-sans · 400, 500, 600</code>
          </div>
        </div>
      </Block>

      <Block title="Type scale" rule="Only these sizes. On mobile, page titles step down one size (text-3xl).">
        <ul className="flex flex-col divide-y divide-border">
          {typeScale.map((t) => (
            <li key={t.token} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:gap-6">
              <span className="flex shrink-0 flex-col sm:w-40">
                <code className="text-sm font-medium text-text">{t.token}</code>
                <span className="text-xs text-text-subtle">
                  {t.px} px · {t.font}
                </span>
              </span>
              <span className={`min-w-0 truncate ${t.className}`}>{t.use}</span>
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Labels" rule="Eyebrow above a serif section title; label-overline for sidebar group names.">
        <div className="flex flex-wrap gap-8">
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow">My lists</span>
            <span className="font-display text-2xl font-semibold">Watching</span>
            <code className="text-xs text-text-subtle">eyebrow</code>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="label-overline">My lists</span>
            <code className="text-xs text-text-subtle">label-overline</code>
          </div>
        </div>
      </Block>
    </div>
  );
}

export function Shapes() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Block title="Radius" rule="Inner radius = outer radius minus the padding, so nested corners look parallel.">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {radii.map((r) => (
            <li key={r.token} className="flex flex-col gap-2">
              <span aria-hidden="true" className={`size-16 border border-border-strong bg-surface-raised ${r.className}`} />
              <code className="text-sm text-text">{r.token}</code>
              <span className="text-xs text-text-muted">
                {r.px} · {r.use}
              </span>
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Shadows" rule="Only for things that float above the page.">
        <ul className="grid grid-cols-2 gap-6">
          {shadows.map((s) => (
            <li key={s.token} className="flex flex-col gap-3">
              <span aria-hidden="true" className={`h-16 rounded-lg bg-surface-raised ${s.className}`} />
              <code className="text-sm text-text">{s.token}</code>
              <span className="text-xs text-text-muted">{s.use}</span>
            </li>
          ))}
        </ul>
      </Block>
    </div>
  );
}

export function Icons() {
  return (
    <Block
      title="Icons · lucide-react"
      rule="Outline icons, stroke 1.5, sizes 16, 20 or 24 only. Decorative icons get aria-hidden; an icon alone in a button needs an aria-label."
    >
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        {icons.map(({ name, icon: Icon }) => (
          <li
            key={name}
            className="flex flex-col items-center gap-2 rounded-md border border-border px-2 py-3 text-center"
          >
            <Icon aria-hidden="true" size={24} strokeWidth={1.5} className="text-text" />
            <code className="w-full truncate text-2xs text-text-muted">{name}</code>
          </li>
        ))}
      </ul>
      <div className="flex items-end gap-6 text-text-muted">
        {[16, 20, 24].map((size) => (
          <span key={size} className="flex flex-col items-center gap-1.5">
            <Film aria-hidden="true" size={size} strokeWidth={1.5} />
            <code className="text-2xs">{size}</code>
          </span>
        ))}
      </div>
    </Block>
  );
}
