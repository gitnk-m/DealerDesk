import * as React from "react";

/**
 * Vertical columns, one per item. items: [{ key, label, value, title, color?, strong? }] in order.
 * color: a CSS colour (default the chart blue). strong: the label under the column is bold and orange.
 * Light grid lines with their values sit behind the columns; each column shows its value on top.
 * Hovering a column shows `title` (e.g. "December 2026: 12 sold"); the values are also read out as a list.
 */
export function ColumnChart({ items, height = 150, label, grid = true }) {
  const [active, setActive] = React.useState(null);
  const top = Math.max(1, ...items.map((i) => i.value));
  const step = Math.max(1, Math.ceil(top / 3));
  const ticks = grid ? [step * 3, step * 2, step] : [];
  const scale = grid ? step * 3 : top;
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex gap-2" aria-hidden="true">
        {grid && (
          <div className="relative w-6 shrink-0 text-right text-[11px] text-muted-foreground" style={{ height: height + 22 }}>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: (t / scale) * height }}>{t}</span>
            ))}
            <span className="absolute right-0 bottom-0 translate-y-1/2">0</span>
          </div>
        )}
        <div className="relative flex flex-1 items-end gap-2 sm:gap-4" style={{ height: height + 22 }}>
          {ticks.map((t) => (
            <span key={t} className="pointer-events-none absolute inset-x-0 border-t border-border" style={{ bottom: (t / scale) * height }} />
          ))}
          <span className="pointer-events-none absolute inset-x-0 bottom-0 border-b border-muted-foreground/40" />
          {items.map((i) => {
            const h = i.value ? Math.max((i.value / scale) * height, 4) : 0;
            return (
              <div
                key={i.key}
                className="relative flex h-full flex-1 flex-col items-center justify-end"
                onMouseEnter={() => setActive(i.key)}
                onMouseLeave={() => setActive(null)}
              >
                {active === i.key && (
                  <span className="absolute -top-1 z-10 -translate-y-full whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">
                    {i.title}
                  </span>
                )}
                <span className="relative mb-1 text-xs font-semibold tabular-nums text-foreground">{i.value}</span>
                <span
                  className={`relative w-full max-w-14 rounded-t-[4px] transition-opacity ${active && active !== i.key ? "opacity-60" : ""}`}
                  style={{ height: h, background: i.color ?? "var(--chart-3)" }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex gap-2 sm:gap-4" aria-hidden="true">
        {grid && <span className="w-6 shrink-0" />}
        {items.map((i) => (
          <span key={i.key} className={`flex-1 text-center text-xs ${i.strong ? "font-semibold text-brand-orange-deep" : "text-muted-foreground"}`}>{i.label}</span>
        ))}
      </div>
      <ul className="sr-only" aria-label={label}>
        {items.map((i) => <li key={i.key}>{i.title}</li>)}
      </ul>
    </figure>
  );
}
