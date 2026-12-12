"use client";

import type { ListStatus, RatingValue } from "@juno/shared";
import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState } from "react";

import { listStatusLabel } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { canRate, listActions, type ApiResult, type ListActions } from "@/lib/api/list-actions";

export type TrackedMovie = {
  tmdbId: number;
  title: string;
  status: ListStatus | null;
  myRating: RatingValue | null;
};

type Tracking = { status: ListStatus | null; rating: RatingValue | null };

// Rating changes are sent once the user stops for this long, so moving
// across the stars with the arrow keys sends one request, not five.
const RATING_DEBOUNCE_MS = 500;

// Which list a movie is in and my rating, changed instantly on screen (#91,
// #93). If the server says no, the screen goes back to how it was and a
// toast explains it, with Retry. Rules from docs/api/web_routes.md (#161).
// Where the changes go: the real routes. The design system page provides its
// own (ListActionsContext), so its demo cards work without an account.
export const ListActionsContext = createContext<ListActions>(listActions);

export function useTracking(movie: TrackedMovie) {
  const actions = useContext(ListActionsContext);
  const toast = useToast();
  const router = useRouter();
  const [state, setState] = useState<Tracking>({ status: movie.status, rating: movie.myRating });
  // Last state the server accepted, to roll back to.
  const saved = useRef<Tracking>(state);
  const ratingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function apply(next: Tracking) {
    setState(next);
  }

  // The server's reason when it gave one (e.g. "Rate a movie after watching it").
  function rollback(message: string, result: ApiResult, retry: () => void) {
    apply(saved.current);
    const reason = result.ok ? undefined : Object.values(result.errors)[0];
    toast({
      variant: "error",
      title: message,
      description: reason ?? "Check your connection and try again.",
      action: { label: "Retry", onClick: retry },
    });
  }

  // Moving to to_be_watched, or removing, also removes my rating (#161).
  // Callers ask for confirmation first when that would happen (losesRating).
  async function moveTo(status: ListStatus, { quiet = false } = {}) {
    const previous = saved.current;
    if (previous.status === status) return;
    const next: Tracking = { status, rating: status === "to_be_watched" ? null : previous.rating };
    apply(next);
    const result = await actions.addToList(status, movie.tmdbId);
    if (!result.ok) return rollback(`Could not move ${movie.title}`, result, () => void moveTo(status));
    saved.current = next;
    // The sidebar counts and the lists on screen come from the server.
    router.refresh();
    if (quiet) return;
    // Undo only when nothing was lost (a removed rating cannot come back).
    const canUndo = previous.rating === next.rating;
    toast({
      variant: "success",
      title: `${previous.status ? "Moved to" : "Added to"} ${listStatusLabel[status]}`,
      description: movie.title,
      action: canUndo
        ? {
            label: "Undo",
            onClick: () => void (previous.status ? moveTo(previous.status, { quiet: true }) : remove({ quiet: true })),
          }
        : undefined,
    });
  }

  async function remove({ quiet = false } = {}) {
    const previous = saved.current;
    if (!previous.status) return;
    const next: Tracking = { status: null, rating: null };
    apply(next);
    const result = await actions.removeFromList(previous.status, movie.tmdbId);
    if (!result.ok) return rollback(`Could not remove ${movie.title}`, result, () => void remove({ quiet }));
    saved.current = next;
    router.refresh();
    if (quiet) return;
    const status = previous.status;
    toast({
      variant: "success",
      title: `Removed from ${listStatusLabel[status]}`,
      description: movie.title,
      action:
        previous.rating === null ? { label: "Undo", onClick: () => void moveTo(status, { quiet: true }) } : undefined,
    });
  }

  function rate(value: RatingValue | null) {
    if (!canRate(saved.current.status)) return;
    apply({ ...state, rating: value });
    if (ratingTimer.current) clearTimeout(ratingTimer.current);
    ratingTimer.current = setTimeout(async () => {
      const result =
        value === null ? await actions.removeRating(movie.tmdbId) : await actions.rateMovie(movie.tmdbId, value);
      if (!result.ok) {
        return rollback(value === null ? "Could not remove your rating" : "Could not save your rating", result, () =>
          rate(value),
        );
      }
      saved.current = { ...saved.current, rating: value };
    }, RATING_DEBOUNCE_MS);
  }

  // True when going to this list (or removing, with null) would also remove my rating.
  function losesRating(target: ListStatus | null) {
    return state.rating !== null && (target === null || target === "to_be_watched");
  }

  return { ...state, canRate: canRate(state.status), moveTo, remove, rate, losesRating };
}
