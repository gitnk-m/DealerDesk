import * as React from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Horizontal bars for counts by category: the label and number are text, the bar shows the size.
 * items: [{ label, value, note?, to?, muted? }]. Bars are scaled to the largest value (or to `max`).
 * note: a short extra line in muted text (e.g. "40%" or "oldest 12 days"). to: makes the row a link.
 * One colour (the chart blue) for one series; muted rows (e.g. "Other") use the neutral grey.
 * ranked: numbers the rows 1, 2, 3… (the first in orange); a muted row gets a dot instead.
 */
export function BarList({ items, max, empty = "Nothing to show yet.", label, ranked = false }) {
  if (!items.length || items.every((i) => !i.value)) {
    return <p className="py-3 text-[13px] text-muted-foreground">{empty}</p>;
  }
  const top = max ?? Math.max(...items.map((i) => i.value));
  return (
    <ul aria-label={label} className="flex flex-col gap-1">
      {items.map((i, n) => {
        const width = top ? Math.max((i.value / top) * 100, i.value ? 2 : 0) : 0;
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate text-foreground">{i.label}</span>
              <span className="shrink-0 tabular-nums">
                <span className="font-semibold text-foreground">{i.value}</span>
                {i.note && <span className="ml-1.5 text-muted-foreground">{i.note}</span>}
              </span>
            </span>
            <span className="block h-2 w-full rounded-full bg-muted" aria-hidden="true">
              <span
                className={cn("block h-2 rounded-full", i.muted ? "bg-chart-5" : "bg-chart-3")}
                style={{ width: `${width}%` }}
              />
            </span>
          </>
        );
        const row = "flex flex-col gap-1.5 rounded-md px-2 py-1.5";
        const rank = ranked && (
          <span
            aria-hidden="true"
            className={cn(
              "grid size-7 shrink-0 place-items-center rounded-md text-xs font-bold",
              n === 0 && !i.muted ? "bg-brand-orange/15 text-brand-orange-deep" : "bg-muted text-muted-foreground"
            )}
          >
            {i.muted ? "·" : n + 1}
          </span>
        );
        return (
          <li key={i.label} className={ranked ? "flex items-center gap-1" : undefined}>
            {rank}
            {i.to ? (
              <Link
                to={i.to}
                className={cn(row, ranked && "flex-1", "min-h-10 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring")}
              >
                {body}
              </Link>
            ) : (
              <div className={cn(row, ranked && "min-w-0 flex-1", "hover:bg-accent/60")}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
