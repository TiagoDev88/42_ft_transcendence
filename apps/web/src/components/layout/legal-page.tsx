import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { LEGAL_LAST_UPDATED } from "@/lib/site";

export type LegalSection = { id: string; title: string; body: ReactNode };

type LegalPageProps = {
  title: string;
  intro: ReactNode;
  sections: LegalSection[];
};

// Layout of the Privacy Policy and the Terms of Service: title, date,
// table of contents, then one numbered section per topic.
export function LegalPage({ title, intro, sections }: LegalPageProps) {
  return (
    <article className="mx-auto flex w-full max-w-reading flex-col gap-10">
      <header className="flex flex-col gap-3">
        <span className="eyebrow">JUNO</span>
        <h1 className="text-3xl md:text-4xl">{title}</h1>
        <p className="text-sm text-text-subtle">Last updated: {LEGAL_LAST_UPDATED}</p>
        <div className="text-md leading-relaxed text-text-body">{intro}</div>
      </header>

      <Card as="nav" aria-labelledby="toc-title" padding="lg">
        <h2 id="toc-title" className="label-overline font-sans">
          On this page
        </h2>
        <ol className="mt-3 gap-x-6 text-sm sm:columns-2 [&>li]:mb-1.5">
          {sections.map((section, i) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>
                {i + 1}. {section.title}
              </a>
            </li>
          ))}
        </ol>
      </Card>

      {sections.map((section, i) => (
        <section key={section.id} aria-labelledby={section.id} className="flex scroll-mt-6 flex-col gap-3">
          <h2 id={section.id} className="text-2xl">
            {i + 1}. {section.title}
          </h2>
          <div className="flex flex-col gap-3 text-md leading-relaxed text-text-body [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-text [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">{section.body}</div>
        </section>
      ))}
    </article>
  );
}
