import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { Text } from "@/components/ui/typography";
import { formatDate } from "@/lib/dates";

export const NO_VEHICLE = "__none__";

/** Pick one of the matching in-stock bikes (oldest first), or none for now. */
export function VehicleChoice({ vehicles, value, onChange, allowNone = true, id }) {
  if (!vehicles.length) {
    return (
      <Text variant="small" tone="muted" className="rounded-md bg-muted px-3 py-2" id={id}>
        No bike of this variant and colour is in stock. The booking will wait as <strong>Needs vehicle</strong>, and you'll be notified when one arrives.
      </Text>
    );
  }
  return (
    <RadioGroup value={value} onValueChange={onChange} aria-labelledby={id ? `${id}-label` : undefined}>
      {vehicles.map((v) => (
        <RadioOption
          key={v.id}
          value={v.id}
          label={<span className="font-mono tracking-wide">{v.chassisNo}</span>}
          description={<>Engine <span className="font-mono">{v.engineNo}</span> · received {formatDate(v.receivedOn)} from {v.vendorName}</>}
        />
      ))}
      {allowNone && <RadioOption value={NO_VEHICLE} label="Don't block one now" description="The booking waits as Needs vehicle." />}
    </RadioGroup>
  );
}
