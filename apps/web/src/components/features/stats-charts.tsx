import type { StatsBucket } from "@juno/shared";

import { cn } from "@/lib/utils";

// Charts of the stats page (#62): plain HTML and CSS, rendered on the
// server, coloured with the design tokens. No chart library: nothing extra
// to download, nothing that needs JavaScript in the browser.
// Accessibility: the bars are decoration (aria-hidden). The column chart
// carries a screen-reader table with every value; the bar list is a list
// whose items already say "Drama, 12 movies".

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });

/** "8 Dec" for a week, "Dec 26" for a month. Dates are local dates, read as UTC so they never shift. */
export function periodLabel(start: string, unit: "week" | "month"): string {
  const date = new Date(`${start}T00:00:00Z`);
  return unit === "week" ? dayMonth.format(date) : monthYear.format(date);
}

function percent(value: number, max: number): number {
  return max === 0 ? 0 : Math.round((value / max) * 100);
}

/** Movies per week or month, one column per period, oldest on the left. */
export function ColumnChart({
  buckets,
  unit,
  caption,
}: {
  buckets: StatsBucket[];
  unit: "week" | "month";
  caption: string;
}) {
  const max = Math.max(0, ...buckets.map((b) => b.count));
  // About 6 labels whatever the number of columns, plus always the last one.
  const every = Math.max(1, Math.ceil(buckets.length / 6));
  const noun = (count: number) => `${count} ${count === 1 ? "movie" : "movies"}`;

  return (
    <div className="flex flex-col gap-2">
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{unit === "week" ? "Week of" : "Month"}</th>
            <th scope="col">Movies</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((b) => (
            <tr key={b.start}>
              <td>{periodLabel(b.start, unit)}</td>
              <td>{b.count}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div aria-hidden="true" className="flex flex-col gap-2">
        <div className="text-xs text-text-subtle">{max > 0 ? `max ${noun(max)}` : "No movies in this period"}</div>
        <div className="flex h-40 items-end gap-0.5 border-b border-border sm:gap-1">
          {buckets.map((b) => (
            <div
              key={b.start}
              title={`${periodLabel(b.start, unit)}: ${noun(b.count)}`}
              className={cn("min-w-0 flex-1 rounded-t-sm", b.count > 0 ? "bg-accent" : "bg-transparent")}
              // At least 2 % so a column of 1 next to one of 40 is still visible.
              style={{ height: b.count > 0 ? `${Math.max(2, percent(b.count, max))}%` : 0 }}
            />
          ))}
        </div>
        <div className="flex gap-0.5 text-2xs text-text-subtle sm:gap-1">
          {buckets.map((b, i) => (
            <div
              key={b.start}
              // The last label ends at the right edge instead of overflowing it.
              className={cn(
                "min-w-0 flex-1 overflow-visible whitespace-nowrap",
                i === buckets.length - 1 && "flex justify-end",
              )}
            >
              {i % every === 0 || i === buckets.length - 1 ? periodLabel(b.start, unit) : ""}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Horizontal bars with a label and a count (genres, ratings). */
export function BarList({
  items,
  unit,
}: {
  items: { key: string; label: string; count: number }[];
  unit: [singular: string, plural: string];
}) {
  const max = Math.max(0, ...items.map((item) => item.count));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.key} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate">{item.label}</span>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-surface-raised">
            <span
              className="block h-full rounded-full bg-accent"
              style={{ width: `${item.count > 0 ? Math.max(2, percent(item.count, max)) : 0}%` }}
            />
          </span>
          <span className="text-text-muted tabular-nums">
            {item.count}
            <span className="sr-only"> {item.count === 1 ? unit[0] : unit[1]}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
