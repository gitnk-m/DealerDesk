/**
 * Half a ring split in two, for one share of a whole (e.g. cash vs finance).
 * parts: [{ label, value, color }] (two, the first drawn from the left). Shows the second part's share in the middle.
 */
export function GaugeChart({ parts, caption, label }) {
  const total = parts[0].value + parts[1].value;
  const share = total ? parts[1].value / total : 0;
  const R = 80, cx = 100, cy = 100;
  const at = (f) => { const a = Math.PI * (1 - f); return [cx + R * Math.cos(a), cy - R * Math.sin(a)]; };
  const split = 1 - share; // where the first part ends, as a fraction of the half ring
  const arc = (f0, f1) => { const [x0, y0] = at(f0); const [x1, y1] = at(f1); return `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`; };
  const a = Math.PI * (1 - split);
  return (
    <svg viewBox="0 0 200 112" className="w-48 shrink-0" role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.value}`).join(", ")}`}>
      <path d={arc(0, 1)} fill="none" stroke="var(--muted)" strokeWidth="24" />
      {parts[0].value > 0 && <path d={arc(0, split)} fill="none" stroke={parts[0].color} strokeWidth="24" />}
      {parts[1].value > 0 && <path d={arc(split, 1)} fill="none" stroke={parts[1].color} strokeWidth="24" />}
      {parts[0].value > 0 && parts[1].value > 0 && (
        <line x1={cx + 66 * Math.cos(a)} y1={cy - 66 * Math.sin(a)} x2={cx + 94 * Math.cos(a)} y2={cy - 94 * Math.sin(a)} className="stroke-card" strokeWidth="3" />
      )}
      <text x="100" y="92" textAnchor="middle" className="fill-foreground font-display" fontWeight="700" fontSize="28">{Math.round(share * 100)}%</text>
      <text x="100" y="108" textAnchor="middle" className="fill-muted-foreground" fontSize="11">{caption}</text>
    </svg>
  );
}
