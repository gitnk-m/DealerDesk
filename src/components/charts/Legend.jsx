/** Colour key for a chart: items [{ label, color, value?, note? }]. Always shown with text, never colour alone. */
export function Legend({ items, className = "" }) {
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] ${className}`}>
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} />
          <span className="text-foreground">{i.label}</span>
          {i.value != null && <span className="font-semibold tabular-nums text-foreground">{i.value}</span>}
          {i.note && <span className="tabular-nums text-muted-foreground">{i.note}</span>}
        </li>
      ))}
    </ul>
  );
}
