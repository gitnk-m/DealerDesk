import * as React from "react";
import { Combobox } from "@/components/ui/combobox";

/** Colours already used for this variant first, then the dealership's other colours; a new colour can be typed. */
export function colourSuggestions(vehicles, variantId) {
  const forVariant = new Set();
  const others = new Set();
  for (const v of vehicles) (v.variantId === variantId ? forVariant : others).add(v.colour);
  return [...[...forVariant].sort(), ...[...others].filter((c) => !forVariant.has(c)).sort()];
}

export const ColourPicker = React.forwardRef(({ value, onChange, suggestions, ...props }, ref) => (
  <Combobox
    ref={ref}
    value={value}
    onChange={onChange}
    options={suggestions}
    allowCreate
    placeholder="Choose or type a colour"
    searchPlaceholder="Search or type a colour…"
    createLabel={(t) => `New colour "${t}"`}
    {...props}
  />
));
ColourPicker.displayName = "ColourPicker";
