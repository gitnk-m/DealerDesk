import * as React from "react";
import { Combobox } from "@/components/ui/combobox";
import { usePartners } from "@/features/partners/queries";

/** Pick a financier from the dealership's list (hidden ones are not offered). Works inside FormField. */
export const FinancierPicker = React.forwardRef(({ value, onChange, ...props }, ref) => {
  const { data: financiers = [], isLoading } = usePartners("financiers");
  const options = React.useMemo(
    () => financiers.filter((f) => !f.hidden || f.id === value).map((f) => ({ value: f.id, label: f.city ? `${f.name} · ${f.city}` : f.name })),
    [financiers, value]
  );
  return (
    <Combobox
      ref={ref}
      value={value}
      onChange={onChange}
      options={options}
      placeholder={isLoading ? "Loading…" : options.length ? "Choose a financier" : "No financiers yet"}
      searchPlaceholder="Type a financier's name…"
      emptyText="Not on your list."
      {...props}
    />
  );
});
FinancierPicker.displayName = "FinancierPicker";
