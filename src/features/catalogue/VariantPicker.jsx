import * as React from "react";
import { Combobox } from "@/components/ui/combobox";
import { useCatalogue } from "./queries";

/** Every active variant as one searchable list: "Honda Activa 6G · Standard". */
export function useVariantOptions() {
  const { data: tree = [], isLoading } = useCatalogue();
  const options = React.useMemo(
    () =>
      tree.flatMap((mk) =>
        mk.models.flatMap((mo) => mo.variants.map((v) => ({ value: v.id, label: `${mk.name} ${mo.name} · ${v.name}` })))
      ),
    [tree]
  );
  return { options, isLoading };
}

/**
 * Pick a variant (and so its model and manufacturer) by typing any part of the name.
 * id and aria-* props go to the trigger, so it works inside FormField.
 */
export const VariantPicker = React.forwardRef(({ value, onChange, ...props }, ref) => {
  const { options, isLoading } = useVariantOptions();
  return (
    <Combobox
      ref={ref}
      value={value}
      onChange={onChange}
      options={options}
      placeholder={isLoading ? "Loading…" : options.length ? "Choose model and variant" : "Add variants in Catalogue first"}
      searchPlaceholder="Type a model or variant…"
      emptyText="No match. Check the catalogue."
      {...props}
    />
  );
});
VariantPicker.displayName = "VariantPicker";
