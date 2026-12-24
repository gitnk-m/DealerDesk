import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/toaster";
import { toISODate, fromISODate } from "@/lib/dates";
import { formatINR } from "@/lib/utils";
import { Text } from "@/components/ui/typography";
import { useBalance } from "@/features/accounts/queries";
import { useVehicles } from "@/features/stock/queries";
import { HandledByField } from "@/features/staff/HandledByField";
import { useBookingChange, matchingStock } from "./queries";
import { VehicleChoice } from "./VehicleChoice";

function useAction(open, onOpenChange) {
  const change = useBookingChange();
  const run = async (fn, done) => {
    try {
      await change.mutateAsync(fn);
      toast.success(done);
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  };
  return { change, run, guard: change.isPending ? undefined : onOpenChange };
}

/** Block one of the matching in-stock bikes for a booking that needs a vehicle. */
export function BlockVehicleDialog({ open, onOpenChange, booking }) {
  const { change, run, guard } = useAction(open, onOpenChange);
  const { data: vehicles = [] } = useVehicles();
  const matches = React.useMemo(() => (booking ? matchingStock(vehicles, booking.variantId, booking.colour) : []), [vehicles, booking]);
  const [vehicleId, setVehicleId] = React.useState("");
  React.useEffect(() => {
    if (open) setVehicleId(matches[0]?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (!booking) return null;

  return (
    <Dialog open={open} onOpenChange={guard}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Block a vehicle</DialogTitle>
          <DialogDescription>{booking.modelName} · {booking.variantName} · {booking.colour}, for {booking.customerName}.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <VehicleChoice vehicles={matches} value={vehicleId} onChange={setVehicleId} allowNone={false} />
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost" disabled={change.isPending}>Cancel</Button></DialogClose>
          <Button
            loading={change.isPending}
            disabled={!matches.some((v) => v.id === vehicleId)}
            onClick={() => run((d) => d.bookings.block(booking.id, vehicleId), `${matches.find((v) => v.id === vehicleId)?.chassisNo} blocked`)}
          >
            Block vehicle
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const REASON_COPY = {
  release: {
    title: "Release vehicle",
    description: (b) => `${b.chassisNo} goes back to stock, and the booking waits for a vehicle again.`,
    hint: "For example: customer wants a different colour.",
    keep: "Keep it blocked",
    confirm: "Release vehicle",
    done: "Vehicle released to stock",
    call: (d, b, reason) => d.bookings.release(b.id, reason),
  },
  cancel: {
    title: "Cancel booking",
    description: (b) => (b.chassisNo ? `${b.chassisNo} goes back to stock. This can't be undone.` : "This can't be undone."),
    hint: "For example: customer changed their mind.",
    keep: "Keep booking",
    confirm: "Cancel booking",
    done: "Booking cancelled",
    call: (d, b, reason) => d.bookings.cancel(b.id, reason),
  },
};

/** Release the blocked vehicle, or cancel the booking. Both need a reason, kept in the activity log. */
export function BookingReasonDialog({ open, onOpenChange, booking, mode }) {
  const { change, run, guard } = useAction(open, onOpenChange);
  const { data: balance } = useBalance(open && mode === "cancel" ? booking?.id : null);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (open) {
      setReason("");
      setError("");
    }
  }, [open]);
  if (!booking) return null;
  const copy = REASON_COPY[mode];

  const submit = (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError("Give a reason. It is kept in the activity log.");
      document.getElementById(`booking-${mode}-reason`)?.focus();
      return;
    }
    run((d) => copy.call(d, booking, reason.trim()), copy.done);
  };

  return (
    <Dialog open={open} onOpenChange={guard}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>{copy.description(booking)}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {mode === "cancel" && balance?.customerReceived > 0 && (
              <Text variant="small" className="rounded-md bg-muted px-3 py-2">
                {formatINR(balance.customerReceived)} was paid in advance. It goes to <strong>Refund pending</strong> in Accounts, for Backoffice to pay back.
              </Text>
            )}
            <FormField label="Reason" required hint={copy.hint} error={error} id={`booking-${mode}-reason`}>
              <Textarea value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} maxLength={500} autoFocus />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>{copy.keep}</Button></DialogClose>
            <Button type="submit" variant="destructive" loading={change.isPending}>{copy.confirm}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Change (or clear) the expected delivery date. */
export function DeliveryDateDialog({ open, onOpenChange, booking }) {
  const { change, run, guard } = useAction(open, onOpenChange);
  const [date, setDate] = React.useState(null);
  React.useEffect(() => {
    if (open) setDate(fromISODate(booking?.expectedDeliveryOn));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (!booking) return null;
  return (
    <Dialog open={open} onOpenChange={guard}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Expected delivery</DialogTitle>
          <DialogDescription>When the customer expects to take the bike home.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FormField label="Expected delivery" optional id="booking-delivery">
            <DatePicker value={date} onChange={setDate} minDate={new Date()} />
          </FormField>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost" disabled={change.isPending}>Cancel</Button></DialogClose>
          <Button
            loading={change.isPending}
            onClick={() => run((d) => d.bookings.setExpectedDelivery(booking.id, booking.version, toISODate(date)), "Expected delivery saved")}
          >
            Save date
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Correct who handled the booking. */
export function HandledByDialog({ open, onOpenChange, booking }) {
  const { change, run, guard } = useAction(open, onOpenChange);
  const [staffNameId, setStaffNameId] = React.useState(null);
  React.useEffect(() => {
    if (open) setStaffNameId(booking?.staffNameId ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (!booking) return null;
  return (
    <Dialog open={open} onOpenChange={guard}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Handled by</DialogTitle>
          <DialogDescription>Who dealt with {booking.customerName} for this booking.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <HandledByField value={staffNameId} onChange={setStaffNameId} current={{ id: booking.staffNameId, name: booking.staffName }} id="booking-staff" />
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost" disabled={change.isPending}>Cancel</Button></DialogClose>
          <Button loading={change.isPending} onClick={() => run((d) => d.bookings.setStaffName(booking.id, booking.version, staffNameId), "Name saved")}>
            Save name
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
