import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

// One block of the design system page: the name of what is shown, its rule
// of use, then the live example.
export function DemoBlock({ title, rule, children }: { title: string; rule: string; children: ReactNode }) {
  return (
    <Card as="section" padding="lg" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-xl">{title}</h3>
        <p className="text-sm leading-snug text-text-muted">{rule}</p>
      </div>
      {children}
    </Card>
  );
}
