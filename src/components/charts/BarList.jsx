import * as React from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Horizontal bars for counts by category: the label and number are text, the bar shows the size.
 * items: [{ label, value, note?, to?, muted? }]. Bars are scaled to the largest value (or to `max`).
 * note: a short extra line in muted text (e.g. "40%" or "oldest 12 days"). to: makes the row a link.
 * One colour (the chart blue) for one series; muted rows (e.g. "Other") use the neutral grey.
 */
export function BarList({ items, max, empty = "Nothing to show yet.", label }) {
  if (!items.length || items.every((i) => !i.value)) {
    return <p className="py-3 text-[13px] text-muted-foreground">{empty}</p>;
  }
  const top = max ?? Math.max(...items.map((i) => i.value));
  return (
    <ul aria-label={label} className="flex flex-col gap-1">
      {items.map((i) => {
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
        return (
          <li key={i.label}>
            {i.to ? (
              <Link
                to={i.to}
                className={cn(row, "min-h-10 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring")}
              >
                {body}
              </Link>
            ) : (
              <div className={cn(row, "hover:bg-accent/60")}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
