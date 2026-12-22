/**
 * A funnel of up to three steps, widest first (e.g. enquiries → booked → retailed).
 * steps: [{ label, value, share, note }]. share: "40%"; note: a word after it ("booked").
 * Each step's label and count sit inside its band; its share, with its note under it, sits beside it.
 */
const FILLS = ["var(--chart-blue-strong)", "var(--chart-3)", "var(--chart-blue-soft)"];
const INK = ["#ffffff", "#ffffff", "#0f2a4a"];

export function FunnelChart({ steps, label }) {
  const W = 360, H = 56, GAP = 6, SLOPE = 30, full = 490;
  return (
    <svg
      viewBox={`0 0 ${full} ${steps.length * (H + GAP) - GAP}`}
      className="w-full"
      role="img"
      aria-label={`${label}: ${steps.map((s) => `${s.label} ${s.value}, ${s.share}`).join("; ")}`}
    >
      {steps.map((s, i) => {
        const y = i * (H + GAP);
        const l = i * SLOPE, r = W - i * SLOPE;
        return (
          <g key={s.label}>
            <polygon points={`${l},${y} ${r},${y} ${r - SLOPE},${y + H} ${l + SLOPE},${y + H}`} fill={FILLS[i]} />
            <text x={W / 2} y={y + H / 2 + 5} textAnchor="middle" fontSize="19" fontWeight="600" fill={INK[i]}>{s.label} · {s.value}</text>
            <text x={W + 22} y={y + H / 2 + (s.note ? 2 : 8)} className="fill-foreground font-display" fontSize="24" fontWeight="700">{s.share}</text>
            {s.note && <text x={W + 22} y={y + H / 2 + 24} className="fill-muted-foreground" fontSize="15">{s.note}</text>}
          </g>
        );
      })}
    </svg>
  );
}
