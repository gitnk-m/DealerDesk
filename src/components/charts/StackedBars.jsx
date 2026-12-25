import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Horizontal bars, each made of parts, scaled to the longest. Pair it with a Legend.
 * items: [{ label, total, parts: [{ label, value, color }], note?, to?, title }].
 * total: the text at the end of the bar. note: a short line under it. to: makes the row a link. title: read out and shown on hover.
 */
export function StackedBars({ items, label }) {
  const sum = (i) => i.parts.reduce((t, p) => t + Math.max(p.value, 0), 0);
  const top = Math.max(1, ...items.map(sum));
  return (
    <ul aria-label={label} className="-mx-2 flex flex-col">
      {items.map((i) => {
        const row = "grid grid-cols-[6.25rem_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-md px-2 py-1.5";
        const body = (
          <>
            <span className="truncate text-[13px]">{i.label}</span>
            <span className="flex h-4 gap-0.5" aria-hidden="true">
              {i.parts.filter((p) => p.value > 0).map((p) => (
                <span key={p.label} className="h-full rounded-[4px]" style={{ width: `${(p.value / top) * 100}%`, background: p.color }} />
              ))}
            </span>
            <span className="min-w-8 text-right text-[13px] font-semibold tabular-nums">{i.total}</span>
            {i.note && <span className="col-span-2 col-start-2 text-xs text-muted-foreground">{i.note}</span>}
            <span className="sr-only">{i.title}</span>
          </>
        );
        return (
          <li key={i.label} title={i.title}>
            {i.to ? <Link to={i.to} className={cn(row, "min-h-10 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring")}>{body}</Link> : <div className={row}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}
