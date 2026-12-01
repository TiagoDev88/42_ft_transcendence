import { cn } from "@/lib/utils";

// The four lists. Same names as the realtime contract and the database.
export type ListStatus = "to_be_watched" | "watching" | "watched" | "dropped";

export const listStatusLabel: Record<ListStatus, string> = {
  to_be_watched: "To be watched",
  watching: "Watching",
  watched: "Watched",
  dropped: "Dropped",
};

const styles: Record<ListStatus, { badge: string; dot: string }> = {
  to_be_watched: { badge: "bg-status-to-be-watched-bg text-status-to-be-watched", dot: "bg-status-to-be-watched" },
  watching: { badge: "bg-status-watching-bg text-status-watching", dot: "bg-status-watching" },
  watched: { badge: "bg-status-watched-bg text-status-watched", dot: "bg-status-watched" },
  dropped: { badge: "bg-status-dropped-bg text-status-dropped", dot: "bg-status-dropped" },
};

// Which list a movie is in (MovieCard, movie page). The colour is never the
// only signal: the list name is always written.
export function StatusBadge({ status, className }: { status: ListStatus; className?: string }) {
  const s = styles[status];
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center gap-1.5 rounded-sm px-2 text-2xs font-semibold whitespace-nowrap",
        s.badge,
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", s.dot)} />
      {listStatusLabel[status]}
    </span>
  );
}
