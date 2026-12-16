// The list of toasts on screen, as a pure function so it can be unit tested.
// The toast UI itself is in components/ui/toast.tsx.

/** At most this many toasts on screen; the oldest goes first. */
export const MAX_TOASTS = 3;

/**
 * Adds a toast at the end of the list. A toast with a `key` replaces the one
 * on screen with the same key, so one thing that changes several times in a
 * row (e.g. one conversation receiving three messages, #142) shows one toast
 * with its latest text, not a pile of them.
 */
export function addToast<T extends { key?: string }>(list: readonly T[], toast: T, max = MAX_TOASTS): T[] {
  const kept = toast.key === undefined ? list : list.filter((t) => t.key !== toast.key);
  return [...kept, toast].slice(-max);
}
