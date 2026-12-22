import * as React from "react";

/**
 * A ring split by category, with the total in the middle and a list of the parts beside it.
 * items: [{ label, value, color }] in the order to draw. Hovering a part or its row lights up both.
 */
export function DonutChart({ items, centre, centreLabel, label }) {
  const [active, setActive] = React.useState(null);
  const total = items.reduce((s, i) => s + i.value, 0);
  const R = 52, C = 2 * Math.PI * R, GAP = total > 1 ? 2 : 0;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <svg viewBox="0 0 140 140" className="size-36 shrink-0" role="img" aria-label={`${label}: ${items.map((i) => `${i.label} ${i.value}`).join(", ")}`}>
        <g transform="rotate(-90 70 70)" fill="none" strokeWidth="22">
          {items.map((i) => {
            const len = (i.value / total) * C;
            const seg = (
              <circle
                key={i.label}
                cx="70" cy="70" r={R}
                stroke={i.color}
                strokeDasharray={`${Math.max(len - GAP, 0.01)} ${C}`}
                strokeDashoffset={-offset}
                opacity={active && active !== i.label ? 0.35 : 1}
                onMouseEnter={() => setActive(i.label)}
                onMouseLeave={() => setActive(null)}
              />
            );
            offset += len;
            return seg;
          })}
        </g>
        <text x="70" y="70" textAnchor="middle" className="fill-foreground font-display" fontWeight="700" fontSize="26">{centre}</text>
        <text x="70" y="88" textAnchor="middle" className="fill-muted-foreground" fontSize="11">{centreLabel}</text>
      </svg>
      <ul className="flex w-full flex-col gap-1 text-[13px]">
        {items.map((i) => (
          <li
            key={i.label}
            className={`flex items-center gap-2 rounded-md px-2 py-1 ${active === i.label ? "bg-accent" : ""}`}
            onMouseEnter={() => setActive(i.label)}
            onMouseLeave={() => setActive(null)}
          >
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} />
            <span className="flex-1 text-foreground">{i.label}</span>
            <span className="font-semibold tabular-nums text-foreground">{i.value}</span>
            <span className="w-9 text-right tabular-nums text-muted-foreground">{Math.round((i.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
