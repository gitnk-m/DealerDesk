/**
 * One bar split in two parts, for a share of a whole (e.g. cash vs finance).
 * parts: [{ label, value }] (two). Each part has a colour, a legend entry and its count and share as text.
 */
const COLOURS = ["bg-chart-3", "bg-chart-2"];

export function SplitBar({ parts }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) return <p className="py-3 text-[13px] text-muted-foreground">No sales in this period.</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {parts.map((p, i) => p.value > 0 && (
          <span key={p.label} className={`${COLOURS[i]} h-full first:rounded-l-full last:rounded-r-full`} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`${COLOURS[i]} size-2.5 rounded-full`} />
            <span className="text-foreground">{p.label}</span>
            <span className="font-semibold tabular-nums text-foreground">{p.value}</span>
            <span className="text-muted-foreground tabular-nums">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
