import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Vertical columns in groups, one group per item. items: [{ key, label, title, strong?, values: [{ label, value, color }] }] in order.
 * strong: the label under the group is bold and orange. With more than one series, show a Legend beside it.
 * Light grid lines with their values sit behind the columns; each column shows its value on top.
 * Hovering a group shows `title` (e.g. "December 2026: 12 sold"); the titles are also read out as a list.
 */
export function ColumnChart({ items, height = 150, label }) {
  const [active, setActive] = React.useState(null);
  const top = Math.max(1, ...items.flatMap((i) => i.values.map((v) => v.value)));
  const step = Math.max(1, Math.ceil(top / 3));
  const ticks = [step * 3, step * 2, step];
  const scale = step * 3;
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex gap-2" aria-hidden="true">
        <div className="relative w-6 shrink-0 text-right text-[11px] text-muted-foreground" style={{ height: height + 22 }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: (t / scale) * height }}>{t}</span>
          ))}
          <span className="absolute right-0 bottom-0 translate-y-1/2">0</span>
        </div>
        <div className="relative flex flex-1 items-end gap-1 sm:gap-3" style={{ height: height + 22 }}>
          {ticks.map((t) => (
            <span key={t} className="pointer-events-none absolute inset-x-0 border-t border-border" style={{ bottom: (t / scale) * height }} />
          ))}
          <span className="pointer-events-none absolute inset-x-0 bottom-0 border-b border-muted-foreground/40" />
          {items.map((i) => (
            <div
              key={i.key}
              className={cn("relative flex h-full flex-1 items-end justify-center gap-0.5 transition-opacity", active && active !== i.key && "opacity-60")}
              onMouseEnter={() => setActive(i.key)}
              onMouseLeave={() => setActive(null)}
            >
              {active === i.key && (
                <span className="absolute -top-1 z-10 -translate-y-full whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">
                  {i.title}
                </span>
              )}
              {i.values.map((v) => (
                <span key={v.label} className="flex min-w-0 max-w-7 flex-1 flex-col items-center">
                  <span className="relative mb-1 text-xs font-semibold tabular-nums text-foreground">{v.value}</span>
                  <span className="relative w-full rounded-t-[4px]" style={{ height: v.value ? Math.max((v.value / scale) * height, 4) : 0, background: v.color }} />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-2" aria-hidden="true">
        <span className="w-6 shrink-0" />
        <div className="flex flex-1 gap-1 sm:gap-3">
          {items.map((i) => (
            <span key={i.key} className={cn("flex-1 text-center text-xs", i.strong ? "font-semibold text-brand-orange-deep" : "text-muted-foreground")}>{i.label}</span>
          ))}
        </div>
      </div>
      <ul className="sr-only" aria-label={label}>
        {items.map((i) => <li key={i.key}>{i.title}</li>)}
      </ul>
    </figure>
  );
}
