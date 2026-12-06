"use client";

import type { ListStatus } from "@juno/shared";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Modal, ModalClose } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { listStatusLabel } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";

import type { useTracking } from "./use-tracking";

const order: ListStatus[] = ["watching", "to_be_watched", "watched", "dropped"];
const listOptions = order.map((s) => ({ value: s, label: listStatusLabel[s] }));
// Not a list: removing is one more choice in the same menu, so the selector
// keeps the full width of the card on phones.
const REMOVE = "remove";

type ListSelectorProps = {
  title: string;
  tracking: ReturnType<typeof useTracking>;
  size?: "sm" | "md";
  className?: string;
};

// Add the movie to a list, move it, or remove it (#91). Going to To be
// watched, or removing, deletes my rating, so that asks first (#161).
export function ListSelector({ title, tracking, size = "sm", className }: ListSelectorProps) {
  const [confirm, setConfirm] = useState<ListStatus | "remove" | null>(null);
  const { status } = tracking;

  // The menu gives focus back to its button as it closes. Opening the Modal
  // in the same moment would read that as a click outside and close it, so
  // it opens once the menu is gone.
  function ask(what: ListStatus | "remove") {
    setTimeout(() => setConfirm(what), 0);
  }

  function pick(target: ListStatus) {
    if (tracking.losesRating(target)) ask(target);
    else void tracking.moveTo(target);
  }

  function remove() {
    if (tracking.losesRating(null)) ask("remove");
    else void tracking.remove();
  }

  function confirmed() {
    if (confirm === "remove") void tracking.remove();
    else if (confirm) void tracking.moveTo(confirm);
    setConfirm(null);
  }

  return (
    <div className={cn("flex", className)}>
      <Select
        label={status ? `Move ${title} to another list` : `Add ${title} to a list`}
        hideLabel
        size={size}
        value={status ?? ""}
        placeholder="Add to list…"
        options={status ? [...listOptions, { value: REMOVE, label: "Remove from my lists" }] : listOptions}
        onValueChange={(v) => (v === REMOVE ? remove() : pick(v as ListStatus))}
        className="min-w-0 flex-1"
      />

      <Modal
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={
          confirm === "remove"
            ? `Remove ${title} from your lists?`
            : `Move ${title} to To be watched?`
        }
        description="Your rating of this movie will be removed too. You can rate it again after watching it."
        actions={
          <>
            <ModalClose asChild>
              <Button variant="outline">Cancel</Button>
            </ModalClose>
            <Button variant={confirm === "remove" ? "danger" : "primary"} onClick={confirmed}>
              {confirm === "remove" ? "Remove" : "Move"}
            </Button>
          </>
        }
      />
    </div>
  );
}
