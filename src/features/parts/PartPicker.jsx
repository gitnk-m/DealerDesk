import * as React from "react";
import { Combobox } from "@/components/ui/combobox";
import { useParts } from "./queries";

/** Pick a part by number or name (hidden ones are not offered). id and aria-* props go to the trigger. */
export const PartPicker = React.forwardRef(({ value, onChange, exclude = [], emptyText = "Not on your list. Use Add new part.", ...props }, ref) => {
  const { data: parts = [], isLoading } = useParts();
  const options = React.useMemo(
    () => parts.filter((p) => p.id === value || (!p.hidden && !exclude.includes(p.id))).map((p) => ({ value: p.id, label: `${p.partNo} · ${p.name}` })),
    [parts, value, exclude]
  );
  return (
    <Combobox
      ref={ref} value={value} onChange={onChange} options={options} emptyText={emptyText}
      placeholder={isLoading ? "Loading…" : "Choose a part"} searchPlaceholder="Part number or name…" {...props}
    />
  );
});
PartPicker.displayName = "PartPicker";
