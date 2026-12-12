"use client";

import { Bell, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { DemoBlock } from "./demo-block";

const variants = ["primary", "outline", "ghost", "danger"] as const;
const sizes = ["sm", "md", "lg"] as const;

export function FormsDemo() {
  const [saving, setSaving] = useState(false);
  const [sort, setSort] = useState("recent");

  function save() {
    setSaving(true);
    setTimeout(() => setSaving(false), 1500);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <DemoBlock
        title="Button"
        rule="Primary for the main action of an area, outline next to it, ghost inside rows, danger for destructive actions (after a Modal)."
      >
        {sizes.map((size) => (
          <div key={size} className="flex flex-wrap items-center gap-2">
            {variants.map((variant) => (
              <Button key={variant} variant={variant} size={size}>
                {variant === "danger" && <Trash2 aria-hidden="true" size={16} strokeWidth={1.5} />}
                {variant === "primary" ? "Add movie" : variant[0].toUpperCase() + variant.slice(1)}
              </Button>
            ))}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <Button shape="pill">
            <Plus aria-hidden="true" size={16} strokeWidth={2} />
            Add movie
          </Button>
          <Button loading={saving} onClick={save}>
            {saving ? "Saving…" : "Save (click me)"}
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </DemoBlock>

      <DemoBlock title="IconButton" rule="Only an icon, so aria-label is required. Ghost in bars and rows, outline on the page.">
        <div className="flex flex-wrap items-center gap-2">
          <IconButton aria-label="Notifications">
            <Bell aria-hidden="true" size={18} strokeWidth={1.5} />
          </IconButton>
          <IconButton aria-label="Notifications" variant="outline">
            <Bell aria-hidden="true" size={18} strokeWidth={1.5} />
          </IconButton>
          <IconButton aria-label="Close" size="sm">
            <X aria-hidden="true" size={16} strokeWidth={2} />
          </IconButton>
          <IconButton aria-label="Close" variant="outline" size="sm">
            <X aria-hidden="true" size={16} strokeWidth={2} />
          </IconButton>
          <IconButton aria-label="Open menu" size="touch" disabled>
            <X aria-hidden="true" size={20} strokeWidth={2} />
          </IconButton>
        </div>
      </DemoBlock>

      <DemoBlock title="Input" rule="Always with a visible label. The error replaces the hint and comes from the shared schema.">
        <Input label="Email" type="email" placeholder="you@example.com" hint="We never show it to other users." />
        <Input label="Username" defaultValue="maya" error="This username is already taken" />
        <Input label="Password" type="password" size="lg" placeholder="At least 8 characters" />
        <Input label="Disabled" disabled defaultValue="Read only" />
      </DemoBlock>

      <DemoBlock title="SearchInput" rule="No visible label, so aria-label is required. The shortcut hint is only for the top bar.">
        <SearchInput aria-label="Search movies" placeholder="Search movies" shortcut />
        <SearchInput aria-label="Search in my lists" placeholder="Search in my lists" size="lg" defaultValue="Past Lives" />
      </DemoBlock>

      <DemoBlock title="Textarea" rule="For long text. With maxLength the counter turns red at the limit.">
        <Textarea
          label="Bio"
          maxLength={160}
          defaultValue="Slow cinema and long walks home after the credits."
        />
        <Textarea label="Message" rows={2} error="Write something before sending" />
      </DemoBlock>

      <DemoBlock title="Select and Checkbox" rule="Select for one choice from a short list; Checkbox for on/off choices.">
        <Select
          label="Sort by"
          value={sort}
          onValueChange={setSort}
          options={[
            { value: "recent", label: "Recently added" },
            { value: "title", label: "Title A to Z" },
            { value: "rating", label: "My rating" },
            { value: "year", label: "Release year" },
          ]}
        />
        <Select
          label="Genre"
          placeholder="All genres"
          size="sm"
          error="Choose a genre"
          options={[
            { value: "drama", label: "Drama" },
            { value: "horror", label: "Horror" },
            { value: "documentary", label: "Documentary", disabled: true },
          ]}
        />
        <Checkbox label="Only movies I rated" defaultChecked />
        <Checkbox
          label="I accept the Terms of Service"
          description="Required to create an account."
          error="Accept the Terms to continue"
        />
        <Checkbox label="Disabled" disabled />
      </DemoBlock>
    </div>
  );
}
