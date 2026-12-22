import * as React from "react";

/**
 * Vertical columns over time, one colour. items: [{ key, label, value, title }] oldest first.
 * label sits under each column; the value sits on top. Hovering or focusing a column shows `title`
 * (e.g. "December 2026: 12 sold"). The values are also read out as a list for screen readers.
 */
export function ColumnChart({ items, height = 140, label }) {
  const [active, setActive] = React.useState(null);
  const top = Math.max(1, ...items.map((i) => i.value));
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative flex items-end gap-2" style={{ height: height + 24 }} aria-hidden="true">
        <span className="pointer-events-none absolute inset-x-0 bottom-0 border-b border-border" />
        {items.map((i) => {
          const h = i.value ? Math.max((i.value / top) * height, 4) : 0;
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
              <span className="mb-1 text-xs font-semibold tabular-nums text-foreground">{i.value}</span>
              <span
                className={`w-full max-w-12 rounded-t-[4px] bg-chart-3 transition-opacity ${active && active !== i.key ? "opacity-50" : ""}`}
                style={{ height: h }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-2" aria-hidden="true">
        {items.map((i) => (
          <span key={i.key} className="flex-1 text-center text-xs text-muted-foreground">{i.label}</span>
        ))}
      </div>
      <ul className="sr-only" aria-label={label}>
        {items.map((i) => <li key={i.key}>{i.title}</li>)}
      </ul>
    </figure>
  );
}
