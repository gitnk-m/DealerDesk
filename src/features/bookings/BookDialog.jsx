import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { SimpleSelect } from "@/components/ui/select";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { toISODate } from "@/lib/dates";
import { useVehicles } from "@/features/stock/queries";
import { ColourPicker, colourSuggestions } from "@/features/stock/ColourPicker";
import { useModelOptions } from "@/features/enquiries/queries";
import { HandledByField, useHasStaffNames } from "@/features/staff/HandledByField";
import { useBookingChange, matchingStock } from "./queries";
import { VehicleChoice, NO_VEHICLE } from "./VehicleChoice";

/** Book an open enquiry: variant and colour (required), expected delivery, and block a matching bike if one is in stock. */
export function BookDialog({ open, onOpenChange, enquiry, onBooked }) {
  const change = useBookingChange();
  const { data: vehicles = [] } = useVehicles();
  const { options: models } = useModelOptions();
  const [variantId, setVariantId] = React.useState("");
  const [colour, setColour] = React.useState("");
  const [delivery, setDelivery] = React.useState(null);
  const [vehicleId, setVehicleId] = React.useState(NO_VEHICLE);
  const [staffNameId, setStaffNameId] = React.useState(null);
  const mustPick = useHasStaffNames();
  const [errors, setErrors] = React.useState({});

  React.useEffect(() => {
    if (open && enquiry) {
      setVariantId(enquiry.variantId ?? "");
      setColour(enquiry.colour ?? "");
      setDelivery(null);
      setVehicleId(NO_VEHICLE);
      setStaffNameId(enquiry.staffNameId ?? null);
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, enquiry?.id]);

  const matches = React.useMemo(() => matchingStock(vehicles, variantId, colour), [vehicles, variantId, colour]);
  // choose the oldest matching bike by default; forget a choice that no longer matches
  React.useEffect(() => {
    setVehicleId((cur) => (matches.some((v) => v.id === cur) ? cur : matches[0]?.id ?? NO_VEHICLE));
  }, [matches]);

  if (!enquiry) return null;
  const model = models.find((m) => m.value === enquiry.modelId);
  const clear = (k) => errors[k] && setErrors(({ [k]: _, ...rest }) => rest);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (!variantId) found.variant = "Choose the variant being booked.";
    if (!colour.trim()) found.colour = "Choose the colour being booked.";
    if (mustPick && !staffNameId) found.staff = "Choose who handled this booking.";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`book-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    const blocking = vehicleId !== NO_VEHICLE ? matches.find((v) => v.id === vehicleId) : null;
    try {
      const id = await change.mutateAsync((d) =>
        d.bookings.create({
          enquiryId: enquiry.id,
          variantId,
          colour: colour.trim(),
          expectedDeliveryOn: toISODate(delivery),
          vehicleId: blocking?.id ?? null,
          staffNameId,
        })
      );
      toast.success(blocking ? `Booked, and ${blocking.chassisNo} blocked` : "Booked. It waits for a vehicle.");
      onOpenChange(false);
      onBooked?.(id);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>Book for {enquiry.customerName}</DialogTitle>
            <DialogDescription>{enquiry.modelName}. Saving closes the enquiry as booked.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Variant" required error={errors.variant} id="book-variant">
                <SimpleSelect
                  value={variantId}
                  onValueChange={(v) => { setVariantId(v); clear("variant"); }}
                  options={model?.variants ?? []}
                  placeholder="Choose a variant"
                />
              </FormField>
              <FormField label="Colour" required error={errors.colour} id="book-colour">
                <ColourPicker value={colour} onChange={(c) => { setColour(c); clear("colour"); }} suggestions={colourSuggestions(vehicles, variantId)} />
              </FormField>
            </div>
            <FormField label="Expected delivery" optional id="book-delivery">
              <DatePicker value={delivery} onChange={setDelivery} minDate={new Date()} />
            </FormField>
            <HandledByField
              value={staffNameId}
              onChange={(v) => { setStaffNameId(v); clear("staff"); }}
              current={{ id: staffNameId === enquiry.staffNameId ? enquiry.staffNameId : null, name: enquiry.staffName }}
              error={errors.staff}
              required={mustPick}
              id="book-staff"
            />
            {variantId && colour.trim() && (
              <section className="flex flex-col gap-2" aria-labelledby="book-stock-label">
                <Text variant="label" id="book-stock-label">
                  {matches.length ? `Block a bike now (${matches.length} in stock)` : "Stock"}
                </Text>
                <VehicleChoice vehicles={matches} value={vehicleId} onChange={setVehicleId} id="book-stock" />
              </section>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={change.isPending}>
              {vehicleId !== NO_VEHICLE && matches.length ? "Book and block" : "Book"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
