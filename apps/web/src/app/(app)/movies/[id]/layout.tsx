import type { ReactNode } from "react";

import { ResetOnNavigation } from "@/components/layout/reset-on-navigation";

// A new visit starts this page again with fresh data (see ResetOnNavigation).
export default function Layout({ children }: { children: ReactNode }) {
  return <ResetOnNavigation>{children}</ResetOnNavigation>;
}
