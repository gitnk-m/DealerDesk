import * as React from "react";
import { Combobox } from "@/components/ui/combobox";
import { usePartners } from "@/features/partners/queries";

/**
 * Pick a vendor from the dealership's list (hidden vendors are not offered).
 * partsFirst puts vendors who supply spare parts at the top.
 * id and aria-* props go to the trigger, so it works inside FormField.
 */
export const VendorPicker = React.forwardRef(({ value, onChange, partsFirst = false, placeholder, emptyText = "Not on your list. Use Add vendor.", ...props }, ref) => {
  const { data: vendors = [], isLoading } = usePartners("vendors");
  const options = React.useMemo(
    () => vendors
      .filter((v) => !v.hidden || v.id === value)
      .sort((a, b) => (partsFirst ? Number(b.suppliesParts) - Number(a.suppliesParts) : 0))
      .map((v) => ({ value: v.id, label: v.city ? `${v.name} · ${v.city}` : v.name })),
    [vendors, value, partsFirst]
  );
  return (
    <Combobox
      ref={ref}
      value={value}
      onChange={onChange}
      options={options}
      placeholder={isLoading ? "Loading…" : options.length ? "Choose a vendor" : placeholder ?? "No vendors yet: add one"}
      searchPlaceholder="Type a vendor's name…"
      emptyText={emptyText}
      {...props}
    />
  );
});
VendorPicker.displayName = "VendorPicker";
