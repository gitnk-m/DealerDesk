import { Pencil, Undo2, Trash2, Phone, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Mono, Text, Heading } from "@/components/ui/typography";
import { Skeleton } from "@/components/ui/skeleton";
import { useRetails } from "@/features/retail/queries";
import { useBookings } from "@/features/bookings/queries";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/dates";
import { formatMobile } from "@/lib/utils";

const NOTES = {
  blocked: "Booked for a customer. Release it from the booking before it can be edited or returned.",
};

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 border-b py-2.5 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function CallLink({ mobile }) {
  return (
    <a href={`tel:+91${mobile}`} className="inline-flex items-center gap-1.5 font-medium text-brand-orange-deep underline-offset-4 hover:underline">
      <Phone aria-hidden="true" className="size-3.5" />
      {formatMobile(mobile)}
    </a>
  );
}

/**
 * Who a blocked or retailed vehicle is for. The lists only hold the user's own customers
 * (an admin sees everyone's), so no match means another executive's customer: show nothing about them.
 */
function VehicleCustomer({ vehicle, showOwner, onLeave }) {
  const navigate = useNavigate();
  const sold = vehicle.status === "retailed";
  const retails = useRetails();
  const bookings = useBookings();
  const query = sold ? retails : bookings;
  const title = sold ? "Sold to" : "Booked for";

  if (query.isLoading) {
    return (
      <section aria-label={title} className="flex flex-col gap-2">
        <Heading level={3}>{title}</Heading>
        <Skeleton className="h-24 w-full" />
      </section>
    );
  }
  const record = sold
    ? query.data?.find((r) => r.vehicleId === vehicle.id && r.status === "active")
    : query.data?.find((b) => b.vehicleId === vehicle.id && b.status === "vehicle_blocked");
  if (!record) {
    return (
      <Text variant="small" tone="muted" className="rounded-md bg-muted px-3 py-2">
        {sold ? "Sold by another executive." : "Booked by another executive."}
      </Text>
    );
  }
  const go = (url) => {
    onLeave();
    navigate(url);
  };
  return (
    <section aria-labelledby="vehicle-customer" className="flex flex-col gap-2">
      <Heading level={3} id="vehicle-customer">{title}</Heading>
      <dl>
        <Row label="Customer">{record.customerName}</Row>
        <Row label="Mobile"><CallLink mobile={record.customerMobile} /></Row>
        {sold ? (
          <>
            <Row label="Invoice no."><Mono>{record.invoiceNo}</Mono></Row>
            <Row label="Retail date">{formatDate(record.retailDate)}</Row>
            <Row label="Payment">{record.paymentMethod === "finance" ? `Finance · ${record.financierName}` : "Cash"}</Row>
          </>
        ) : (
          <>
            <Row label="Booked on">{formatDate(record.bookedOn)}</Row>
            {record.expectedDeliveryOn && <Row label="Delivery by">{formatDate(record.expectedDeliveryOn)}</Row>}
          </>
        )}
        {showOwner && <Row label="Executive">{record.ownerName}</Row>}
      </dl>
      <Button variant="outline" className="self-start" onClick={() => go(sold ? `/bookings?sale=${record.id}` : `/bookings?open=${record.id}`)}>
        {sold ? "Open sale" : "Open booking"}
        <ArrowRight aria-hidden="true" />
      </Button>
    </section>
  );
}

/** One vehicle's details. Admins can correct, return or remove a vehicle that is in stock. */
export function VehicleSheet({ open, onOpenChange, vehicle, canEdit, showOwner, onEdit, onReturn, onRemove }) {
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
          {(vehicle.status === "blocked" || vehicle.status === "retailed") && (
            <VehicleCustomer vehicle={vehicle} showOwner={showOwner} onLeave={() => onOpenChange(false)} />
          )}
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
