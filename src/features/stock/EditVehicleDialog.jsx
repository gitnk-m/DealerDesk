import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/toaster";
import { toISODate, fromISODate } from "@/lib/dates";
import { VariantPicker } from "@/features/catalogue/VariantPicker";
import { VendorPicker } from "@/features/vendors/VendorPicker";
import { ColourPicker, colourSuggestions } from "./ColourPicker";
import { useVehicleChange, cleanCode, CHASSIS, ENGINE } from "./queries";

const initial = (v) => ({
  vendorId: v?.vendorId ?? "",
  receivedOn: fromISODate(v?.receivedOn),
  variantId: v?.variantId ?? "",
  colour: v?.colour ?? "",
  chassisNo: v?.chassisNo ?? "",
  engineNo: v?.engineNo ?? "",
});

/** Correct a typing mistake on an in-stock vehicle. Admin only. */
export function EditVehicleDialog({ open, onOpenChange, vehicle, vehicles }) {
  const change = useVehicleChange();
  const [values, setValues] = React.useState(() => initial(vehicle));
  const [errors, setErrors] = React.useState({});

  React.useEffect(() => {
    if (open) {
      setValues(initial(vehicle));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, vehicle?.id]);

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };

  function validate() {
    const e = {};
    const others = vehicles.filter((v) => v.id !== vehicle.id && v.status !== "returned_to_vendor");
    const chassis = cleanCode(values.chassisNo);
    const engine = cleanCode(values.engineNo);
    if (!values.vendorId) e.vendorId = "Choose the vendor this vehicle came from.";
    if (!values.receivedOn) e.receivedOn = "Choose the date it arrived.";
    if (!values.variantId) e.variantId = "Choose the model and variant.";
    if (!values.colour.trim()) e.colour = "Choose or type the colour.";
    if (!CHASSIS.test(chassis)) e.chassisNo = `17 letters and numbers (${chassis.length} entered).`;
    else if (others.some((v) => v.chassisNo === chassis)) e.chassisNo = "Another vehicle in your stock has this chassis number.";
    if (!ENGINE.test(engine)) e.engineNo = "5 to 20 letters and numbers.";
    else if (others.some((v) => v.engineNo === engine)) e.engineNo = "Another vehicle in your stock has this engine number.";
    return e;
  }

  async function submit(e) {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`edit-vehicle-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((v) =>
        v.update(vehicle.id, vehicle.version, {
          vendorId: values.vendorId,
          receivedOn: toISODate(values.receivedOn),
          variantId: values.variantId,
          colour: values.colour.trim(),
          chassisNo: cleanCode(values.chassisNo),
          engineNo: cleanCode(values.engineNo),
        })
      );
      toast.success("Vehicle details saved");
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  const id = (f) => `edit-vehicle-${f}`;
  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>Edit vehicle details</DialogTitle>
            <DialogDescription>Correct a mistake made when the vehicle was received.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormField label="Vendor" required error={errors.vendorId} id={id("vendorId")}>
              <VendorPicker value={values.vendorId} onChange={set("vendorId")} />
            </FormField>
            <FormField label="Received on" required error={errors.receivedOn} id={id("receivedOn")}>
              <DatePicker value={values.receivedOn} onChange={set("receivedOn")} maxDate={new Date()} clearable={false} />
            </FormField>
            <FormField label="Model and variant" required error={errors.variantId} id={id("variantId")}>
              <VariantPicker value={values.variantId} onChange={set("variantId")} />
            </FormField>
            <FormField label="Colour" required error={errors.colour} id={id("colour")}>
              <ColourPicker value={values.colour} onChange={set("colour")} suggestions={colourSuggestions(vehicles, values.variantId)} />
            </FormField>
            <FormField label="Chassis no." required hint="17 characters" error={errors.chassisNo} id={id("chassisNo")}>
              <Input value={values.chassisNo} onChange={(e) => set("chassisNo")(e.target.value)} className="font-mono uppercase" maxLength={24} autoComplete="off" spellCheck={false} />
            </FormField>
            <FormField label="Engine no." required error={errors.engineNo} id={id("engineNo")}>
              <Input value={values.engineNo} onChange={(e) => set("engineNo")(e.target.value)} className="font-mono uppercase" maxLength={24} autoComplete="off" spellCheck={false} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={change.isPending}>Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
