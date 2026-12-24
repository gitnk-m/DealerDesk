import * as React from "react";
import { FormField } from "@/components/ui/form-field";
import { SimpleSelect } from "@/components/ui/select";
import { usePartners } from "@/features/partners/queries";

const NONE = "__none__";

/**
 * Who handled an enquiry or booking, picked from the staff names the Admin keeps.
 * value: a staff name id, or null. current: { id, name } already saved, kept in the list even if hidden since.
 */
export function HandledByField({ value, onChange, current, error, required = false, disabled = false, id }) {
  const { data: people = [], isLoading } = usePartners("staffNames");
  const options = people.filter((p) => !p.hidden).map((p) => ({ value: p.id, label: p.name }));
  if (current?.id && !options.some((o) => o.value === current.id)) options.push({ value: current.id, label: current.name });
  const empty = !isLoading && options.length === 0;
  return (
    <FormField
      label="Handled by"
      required={required}
      optional={!required}
      error={error}
      hint={empty ? "No names yet. The admin adds them in Logins." : undefined}
      id={id}
    >
      <SimpleSelect
        value={value ?? (required ? "" : NONE)}
        onValueChange={(v) => onChange(v === NONE ? null : v)}
        disabled={disabled || empty}
        placeholder="Choose a name"
        options={required ? options : [{ value: NONE, label: "Not set" }, ...options]}
      />
    </FormField>
  );
}

/** Are there names to choose from? New enquiries and bookings must have one only if there are. */
export function useHasStaffNames() {
  const { data = [] } = usePartners("staffNames");
  return data.some((p) => !p.hidden);
}
