/**
 * One bar split into parts, for shares of a whole. parts: [{ label, value, color }].
 * Thin surface gaps separate the parts. Pair it with a Legend or labelled tiles: colour is never the only cue.
 */
export function SplitBar({ parts, height = "h-3", className = "" }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) return null;
  return (
    <div className={`flex w-full gap-0.5 overflow-hidden rounded-full ${height} ${className}`} aria-hidden="true">
      {parts.filter((p) => p.value > 0).map((p) => (
        <span key={p.label} className="h-full" style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
      ))}
    </div>
  );
}
