import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { toISODate, fromISODate } from "@/lib/dates";
import { useVehicleChange } from "./queries";

const COPY = {
  return: {
    title: "Return to vendor",
    description: (v) => `Send this vehicle back to ${v.vendorName}. It leaves your stock but stays on record.`,
    reasonHint: "For example: damaged in transport, wrong colour sent.",
    confirm: "Return vehicle",
    done: "Vehicle returned to vendor",
  },
  remove: {
    title: "Remove vehicle",
    description: () => "Only for a vehicle entered by mistake (it never arrived, or was entered twice). It disappears from the stock list.",
    reasonHint: "For example: entered twice.",
    confirm: "Remove vehicle",
    done: "Vehicle removed",
  },
};

/** Return an in-stock vehicle to its vendor, or remove one entered by mistake. Both need a reason and are logged. */
export function ReturnVehicleDialog({ open, onOpenChange, vehicle, mode = "return" }) {
  const change = useVehicleChange();
  const copy = COPY[mode];
  const [returnedOn, setReturnedOn] = React.useState(new Date());
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState({});

  React.useEffect(() => {
    if (open) {
      setReturnedOn(new Date());
      setReason("");
      setErrors({});
    }
  }, [open]);

  if (!vehicle) return null;
  const receivedOn = fromISODate(vehicle.receivedOn);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (mode === "return" && !returnedOn) found.date = "Choose the date it went back.";
    if (!reason.trim()) found.reason = "Give a reason. It is kept in the activity log.";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`vehicle-${mode}-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((v) =>
        mode === "return" ? v.returnToVendor(vehicle.id, toISODate(returnedOn), reason.trim()) : v.remove(vehicle.id, reason.trim())
      );
      toast.success(copy.done);
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>{copy.description(vehicle)}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Text variant="small" className="rounded-md bg-muted px-3 py-2">
              {vehicle.manufacturerName} {vehicle.modelName} · {vehicle.variantName} · {vehicle.colour}
              <span className="block font-mono text-xs tracking-wide text-muted-foreground">{vehicle.chassisNo}</span>
            </Text>
            {mode === "return" && (
              <FormField label="Returned on" required error={errors.date} id="vehicle-return-date">
                <DatePicker value={returnedOn} onChange={(d) => { setReturnedOn(d); setErrors(({ date: _, ...r }) => r); }} minDate={receivedOn ?? undefined} maxDate={new Date()} clearable={false} />
              </FormField>
            )}
            <FormField label="Reason" required hint={copy.reasonHint} error={errors.reason} id={`vehicle-${mode}-reason`}>
              <Textarea value={reason} onChange={(e) => { setReason(e.target.value); setErrors(({ reason: _, ...r }) => r); }} maxLength={500} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={change.isPending}>Keep in stock</Button>
            </DialogClose>
            <Button type="submit" variant="destructive" loading={change.isPending}>{copy.confirm}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
