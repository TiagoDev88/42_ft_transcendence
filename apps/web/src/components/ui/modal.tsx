"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { iconButtonVariants } from "./icon-button";

type ModalProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // Element that opens the modal, e.g. <Button variant="danger">Remove</Button>.
  trigger?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  // Body content (a short form, a list).
  children?: ReactNode;
  // Buttons at the bottom. Wrap Cancel in <ModalClose asChild>.
  actions?: ReactNode;
  // false: Esc, a click outside and the X do not close it; only an action
  // does (the API key shown once). Keep one action focused, so it stays usable.
  dismissible?: boolean;
  className?: string;
};

export const ModalClose = Dialog.Close;

// Dialog over the page: confirm a destructive action, short forms.
// Radix keeps the focus inside, Esc and the close button close it, and focus
// goes back to the trigger afterwards (D-3).
export function Modal({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  actions,
  dismissible = true,
  className,
}: ModalProps) {
  const stay = dismissible ? undefined : (event: Event) => event.preventDefault();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <Dialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-1/2 flex-col gap-4 overflow-y-auto rounded-lg border border-border-strong bg-surface p-5.5 shadow-overlay",
            className,
          )}
          {...(description ? {} : { "aria-describedby": undefined })}
          onEscapeKeyDown={stay}
          onInteractOutside={stay}
        >
          <div className="flex items-start gap-3">
            <Dialog.Title className="flex-1 font-display text-xl leading-tight font-semibold">{title}</Dialog.Title>
            {dismissible && (
              <Dialog.Close
                aria-label="Close"
                className={iconButtonVariants({ size: "sm", className: "-mt-1.5 -mr-1.5" })}
              >
                <X aria-hidden="true" size={18} strokeWidth={2} />
              </Dialog.Close>
            )}
          </div>
          {description && (
            <Dialog.Description className="leading-snug text-text-muted">{description}</Dialog.Description>
          )}
          {children}
          {actions && <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
