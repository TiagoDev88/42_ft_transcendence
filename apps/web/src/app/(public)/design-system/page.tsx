import type { Metadata } from "next";

import { DisplayDemo } from "./display-demo";
import { FormsDemo } from "./forms-demo";
import { Colours, Icons, Shapes, Typography } from "./foundations";
import { MoviesDemo } from "./movies-demo";

export const metadata: Metadata = {
  title: "Design system · JUNO",
  description: "JUNO's colours, typography, icons and shared components, with when to use each.",
};

const sections = [
  { id: "colours", eyebrow: "Foundations", title: "Colours", content: <Colours /> },
  { id: "typography", eyebrow: "Foundations", title: "Typography", content: <Typography /> },
  { id: "shapes", eyebrow: "Foundations", title: "Radius and shadows", content: <Shapes /> },
  { id: "icons", eyebrow: "Foundations", title: "Icons", content: <Icons /> },
  { id: "forms", eyebrow: "Components", title: "Forms", content: <FormsDemo /> },
  { id: "display", eyebrow: "Components", title: "Display and feedback", content: <DisplayDemo /> },
  { id: "movies", eyebrow: "JUNO", title: "Movies", content: <MoviesDemo /> },
];

// The design system (bonus #81, page #83). Public, so the evaluators can open
// it without an account. Every example uses the real components from
// components/ui and only the tokens from styles/tokens.css.
export default function DesignSystemPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-14">
      <header className="flex flex-col gap-4">
        <span className="eyebrow">JUNO</span>
        <h1 className="text-3xl md:text-4xl">Design system</h1>
        <p className="max-w-reading text-md leading-relaxed text-text-body">
          The colours, type, icons and shared components JUNO is built with, and when to use each one. Pages only
          use these tokens and components, so the whole app looks and behaves the same way.
        </p>
        <nav aria-label="Design system sections">
          <ul className="flex flex-wrap gap-2">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="flex h-(--control-sm) items-center rounded-full border border-border-strong px-3.5 text-sm text-text-muted hover:border-accent hover:text-text"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {sections.map((s) => (
        <section key={s.id} aria-labelledby={s.id} className="flex scroll-mt-6 flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow">{s.eyebrow}</span>
            <h2 id={s.id} className="text-2xl">
              {s.title}
            </h2>
          </div>
          {s.content}
        </section>
      ))}
    </div>
  );
}
