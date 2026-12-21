import * as React from "react";
import { Input } from "@/components/ui/input";

/** Digits typed or pasted -> "DD/MM/YYYY" as far as typed: "1503" -> "15/03". */
export function toDMYText(text) {
  const d = String(text ?? "").replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/**
 * A date typed as DD/MM/YYYY, for dates far in the past (date of birth) where a calendar is slow.
 * value / onChange(text) carry the text; read it with parseDMY from @/lib/dates.
 * id and aria-* props go to the input, so it works inside FormField.
 */
const DateInput = React.forwardRef(({ value, onChange, className, ...props }, ref) => (
  <Input
    ref={ref}
    inputMode="numeric"
    autoComplete="off"
    placeholder="DD/MM/YYYY"
    maxLength={10}
    value={value}
    onChange={(e) => {
      const typed = e.target.value;
      // Let a deleted slash stay deleted; otherwise add slashes as the digits come in.
      onChange?.(typed.length < (value?.length ?? 0) ? typed.replace(/[^\d/]/g, "") : toDMYText(typed));
    }}
    className={className}
    {...props}
  />
));
DateInput.displayName = "DateInput";

export { DateInput };
