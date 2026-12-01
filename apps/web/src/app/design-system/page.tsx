import type { Metadata } from "next";

import { Footer } from "@/components/layout/footer";

import { DisplayDemo } from "./display-demo";
import { FormsDemo } from "./forms-demo";

export const metadata: Metadata = { title: "Design system · JUNO" };

// Every shared component with its variants (bonus #81). Public, so the
// evaluators can open it without an account. Tokens and rules: #83.
export default function DesignSystemPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 py-10 md:px-10">
      <header className="flex flex-col gap-2">
        <span className="eyebrow">JUNO</span>
        <h1 className="text-4xl">Design system</h1>
        <p className="max-w-reading leading-relaxed text-text-muted">
          The shared components of the app, with their variants and when to use them. They only use the
          design tokens.
        </p>
      </header>

      <section aria-labelledby="forms" className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <span className="eyebrow">Components</span>
          <h2 id="forms" className="text-2xl">
            Forms
          </h2>
        </div>
        <FormsDemo />
      </section>

      <section aria-labelledby="display" className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <span className="eyebrow">Components</span>
          <h2 id="display" className="text-2xl">
            Display and feedback
          </h2>
        </div>
        <DisplayDemo />
      </section>

      <Footer />
    </main>
  );
}
