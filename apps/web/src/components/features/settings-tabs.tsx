import { LinkTabs } from "@/components/ui/link-tabs";

const tabs = [
  { href: "/settings/profile", label: "Edit profile" },
  { href: "/settings/api-keys", label: "API keys" },
] as const;

// The settings pages side by side (screens.md): Edit profile and API keys (#199).
// The user card's settings button opens the first one.
export function SettingsTabs({ active }: { active: (typeof tabs)[number]["href"] }) {
  return <LinkTabs label="Settings" tabs={tabs.map((t) => ({ ...t, active: t.href === active }))} />;
}
