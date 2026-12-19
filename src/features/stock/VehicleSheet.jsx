import { Pencil, Undo2, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Mono, Text } from "@/components/ui/typography";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/dates";

const NOTES = {
  blocked: "Blocked for a booking. Release it from the booking before it can be edited or returned.",
  retailed: "Sold to a customer. Its details are kept with the customer's record.",
};

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 border-b py-2.5 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** One vehicle's details. Admins can correct, return or remove a vehicle that is in stock. */
export function VehicleSheet({ open, onOpenChange, vehicle, canEdit, onEdit, onReturn, onRemove }) {
  if (!vehicle) return null;
  const editable = canEdit && vehicle.status === "in_stock";
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{vehicle.manufacturerName} {vehicle.modelName}</SheetTitle>
          <SheetDescription>{vehicle.variantName} · {vehicle.colour}</SheetDescription>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <StatusBadge type="vehicle" status={vehicle.status} />
            {vehicle.returnedByCustomer && <span className="text-xs font-semibold text-brand-orange-deep">Returned by a customer before</span>}
          </div>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-4">
          <dl>
            <Row label="Chassis no."><Mono>{vehicle.chassisNo}</Mono></Row>
            <Row label="Engine no."><Mono>{vehicle.engineNo}</Mono></Row>
            <Row label="Colour">{vehicle.colour}</Row>
            <Row label="Vendor">{vehicle.vendorName}</Row>
            <Row label="Received on">{formatDate(vehicle.receivedOn)}</Row>
            {vehicle.status === "returned_to_vendor" && (
              <>
                <Row label="Returned on">{formatDate(vehicle.returnedOn)}</Row>
                <Row label="Reason"><span className="whitespace-pre-line">{vehicle.returnReason}</span></Row>
              </>
            )}
          </dl>
          {NOTES[vehicle.status] && <Text variant="small" tone="muted" className="rounded-md bg-muted px-3 py-2">{NOTES[vehicle.status]}</Text>}
        </SheetBody>
        {editable && (
          <SheetFooter className="sm:justify-between">
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="ghost" className="text-destructive" onClick={onRemove}>
                <Trash2 aria-hidden="true" />
                Remove
              </Button>
              <Button variant="outline" onClick={onReturn}>
                <Undo2 aria-hidden="true" />
                Return to vendor
              </Button>
            </div>
            <Button variant="navy" onClick={onEdit}>
              <Pencil aria-hidden="true" />
              Edit details
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
