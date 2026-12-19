import * as React from "react";
import { Combobox } from "@/components/ui/combobox";
import { usePartners } from "@/features/partners/queries";

/**
 * Pick a vendor from the dealership's list (hidden vendors are not offered).
 * id and aria-* props go to the trigger, so it works inside FormField.
 */
export const VendorPicker = React.forwardRef(({ value, onChange, ...props }, ref) => {
  const { data: vendors = [], isLoading } = usePartners("vendors");
  const options = React.useMemo(
    () => vendors.filter((v) => !v.hidden || v.id === value).map((v) => ({ value: v.id, label: v.city ? `${v.name} · ${v.city}` : v.name })),
    [vendors, value]
  );
  return (
    <Combobox
      ref={ref}
      value={value}
      onChange={onChange}
      options={options}
      placeholder={isLoading ? "Loading…" : options.length ? "Choose a vendor" : "No vendors yet: add one"}
      searchPlaceholder="Type a vendor's name…"
      emptyText="Not on your list. Use Add vendor."
      {...props}
    />
  );
});
VendorPicker.displayName = "VendorPicker";
