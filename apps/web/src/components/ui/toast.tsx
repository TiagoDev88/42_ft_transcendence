"use client";

import { CircleAlert, CircleCheck, Info, X, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { addToast } from "@/lib/toast-queue";
import { cn } from "@/lib/utils";

type ToastVariant = "success" | "error" | "info";

export type ToastInput = {
  variant?: ToastVariant;
  title: string;
  description?: string;
  // One quick action, e.g. { label: "Undo", onClick: undo }.
  action?: { label: string; onClick: () => void };
  // Optional: a new toast with the same key replaces the one on screen
  // instead of stacking (e.g. one toast per notification, #142).
  key?: string;
};

type ToastItem = ToastInput & { id: number; variant: ToastVariant };

const AUTO_CLOSE_MS = 5000;
// Errors stay longer: they usually say what to do next.
const ERROR_CLOSE_MS = 8000;

const looks: Record<ToastVariant, { icon: LucideIcon; iconClass: string }> = {
  success: { icon: CircleCheck, iconClass: "bg-success-muted text-success" },
  error: { icon: CircleAlert, iconClass: "bg-danger-muted text-danger" },
  info: { icon: Info, iconClass: "bg-surface-raised text-text-muted" },
};

const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

// Shows a toast from any client component: const toast = useToast();
// toast({ variant: "success", title: "Added to Watching", description: "Past Lives" })
export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error("useToast must be used inside <ToastProvider>");
  return toast;
}

function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const { icon: Icon, iconClass } = looks[item.variant];
  const [paused, setPaused] = useState(false);

  // Every toast closes on its own: errors after 8 s, the others after 5 s.
  // The timer stops while the pointer or the focus is on the toast, so it
  // can still be read or closed with the button.
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onDismiss(item.id), item.variant === "error" ? ERROR_CLOSE_MS : AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [item.id, item.variant, paused, onDismiss]);

  return (
    <li
      role={item.variant === "error" ? "alert" : undefined}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex w-full items-center gap-3 rounded-md border border-border-strong bg-surface-raised py-3 pr-2 pl-3.5 shadow-overlay sm:w-95"
    >
      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", iconClass)}>
        <Icon aria-hidden="true" size={16} strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-semibold">{item.title}</span>
        {item.description && <span className="text-xs text-text-muted">{item.description}</span>}
      </span>
      {item.action && (
        <button
          type="button"
          onClick={() => {
            item.action?.onClick();
            onDismiss(item.id);
          }}
          className="h-11 shrink-0 rounded-md px-2.5 md:h-9 text-sm font-semibold text-accent hover:bg-border-strong hover:text-accent-hover"
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss"
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-subtle md:size-9 hover:bg-border-strong hover:text-text"
      >
        <X aria-hidden="true" size={16} strokeWidth={2} />
      </button>
    </li>
  );
}

// Put once around the app (root layout). Toasts stack at the bottom right on
// desktop and across the bottom on mobile.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((input: ToastInput) => {
    // At most 3 on screen, the oldest goes first; same key = replaced (toast-queue.ts).
    // The new id restarts the auto-close timer of a replaced toast.
    setItems((list) => addToast(list, { ...input, variant: input.variant ?? "info", id: Date.now() + Math.random() }));
  }, []);

  const value = useMemo(() => toast, [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ol
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-60 flex flex-col items-stretch gap-2.5 p-4 sm:items-end sm:p-6"
      >
        {items.map((item) => (
          <Toast key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </ol>
    </ToastContext.Provider>
  );
}
