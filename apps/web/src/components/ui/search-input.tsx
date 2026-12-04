"use client";

import { Search, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type ComponentProps,
} from "react";

import { cn } from "@/lib/utils";

const noop = () => () => {};

export type SearchInputProps = Omit<ComponentProps<"input">, "type" | "size" | "aria-label"> & {
  // Required: a search field has no visible label.
  "aria-label": string;
  // Ctrl+K / ⌘K focuses the field and shows the hint. Use it on one field per page (top bar).
  shortcut?: boolean;
  // Called with "" when the clear button is pressed.
  onValueChange?: (value: string) => void;
  size?: "md" | "lg";
};

// Search field (top bar, Discover, lists): search icon, clear button, optional shortcut hint.
// Put it inside <form action="/discover"> with name="q" to search on Enter without JavaScript.
export function SearchInput({
  shortcut = false,
  size = "md",
  value,
  defaultValue,
  onChange,
  onValueChange,
  className,
  ...props
}: SearchInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const [inner, setInner] = useState(String(defaultValue ?? ""));
  const current = value !== undefined ? String(value) : inner;
  const isMac = useSyncExternalStore(
    noop,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => true,
  );

  useEffect(() => {
    if (!shortcut) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcut]);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    setInner(e.target.value);
    onChange?.(e);
    onValueChange?.(e.target.value);
  }

  function clear() {
    // Uncontrolled: empty the field itself. Controlled: the parent does it in onValueChange.
    if (value === undefined && input.current) input.current.value = "";
    setInner("");
    onValueChange?.("");
    input.current?.focus();
  }

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 rounded-full border border-border-strong bg-surface pr-1.5 pl-3.5 text-text-subtle transition-colors focus-within:border-accent hover:border-icon-off",
        size === "md" ? "h-11 md:h-(--control-md)" : "h-(--control-lg)",
        className,
      )}
    >
      <Search aria-hidden="true" size={16} strokeWidth={1.5} className="shrink-0" />
      <input
        ref={input}
        type="search"
        value={value}
        defaultValue={defaultValue}
        onChange={handleChange}
        aria-keyshortcuts={shortcut ? (isMac ? "Meta+K" : "Control+K") : undefined}
        className={cn(
          "min-w-0 flex-1 bg-transparent text-text placeholder:text-text-subtle focus:outline-none",
          "[&::-webkit-search-cancel-button]:appearance-none",
          size === "md" ? "text-md md:text-sm" : "text-md",
        )}
        {...props}
      />
      {current ? (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-text-subtle hover:bg-surface-raised hover:text-text"
        >
          <X aria-hidden="true" size={14} strokeWidth={2} />
        </button>
      ) : shortcut ? (
        <kbd className="mr-1.5 rounded-sm border border-border-strong px-1.5 py-0.5 font-sans text-2xs text-text-subtle">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      ) : null}
    </div>
  );
}
