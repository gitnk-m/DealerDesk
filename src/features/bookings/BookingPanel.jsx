import * as React from "react";
import { Phone, Lock, Unlock, XCircle, CalendarDays, Receipt, PackageCheck, FileText, Pencil } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Mono, Text } from "@/components/ui/typography";
import { StatusBadge } from "@/components/ui/status-badge";
import { useCan } from "@/app/use-can";
import { formatDate } from "@/lib/dates";
import { useLastDefined } from "@/lib/use-last-defined";
import { RetailDialog } from "@/features/retail/RetailDialog";
import { BlockVehicleDialog, BookingReasonDialog, DeliveryDateDialog, HandledByDialog } from "./BookingActionDialogs";
import { formatMobile } from "@/lib/utils";
import { MoneySection } from "@/features/accounts/MoneySection";
import { MoneyDialogs } from "@/features/accounts/MoneyDialogs";

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-3 border-b py-2.5 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/**
 * A booking's details and its actions: block, release, cancel, change delivery date.
 * The panel steps aside while an action dialog is open.
 */
export function BookingPanel({ bookingId, onClose, bookings, available, sales = [], onOpenSale }) {
  const { canDo } = useCan();
  const [action, setAction] = React.useState(null); // block | release | cancel | delivery | staff | retail
  const [money, setMoney] = React.useState(null); // a money form, see MoneyDialogs
  const current = bookings.find((b) => b.id === bookingId);
  const b = useLastDefined(current);
  const shownAction = useLastDefined(action ?? undefined);
  const canWrite = canDo("bookings");
  const active = b && (b.status === "needs_vehicle" || b.status === "vehicle_blocked");
  const closeAction = (o) => !o && setAction(null);
  const sale = b ? sales.find((r) => r.bookingId === b.id && (b.status !== "retailed" || r.status === "active")) : null;

  return (
    <>
      {b && (
        <Sheet open={Boolean(current) && !action && !money} onOpenChange={(o) => !o && onClose()}>
          <SheetContent size="lg">
            <SheetHeader>
              <SheetTitle>{b.customerName}</SheetTitle>
              <SheetDescription>{b.modelName} · {b.variantName} · {b.colour}</SheetDescription>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <StatusBadge type="booking" status={b.status} />
                {b.status === "needs_vehicle" && available > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-success-foreground">
                    <PackageCheck aria-hidden="true" className="size-3.5" /> {available} matching in stock
                  </span>
                )}
              </div>
            </SheetHeader>
            <SheetBody className="flex flex-col gap-5">
              <dl>
                <Row label="Mobile">
                  <a href={`tel:+91${b.customerMobile}`} className="inline-flex items-center gap-1.5 font-medium text-brand-orange-deep underline-offset-4 hover:underline">
                    <Phone aria-hidden="true" className="size-3.5" />
                    {formatMobile(b.customerMobile)}
                  </a>
                </Row>
                <Row label="Booked">{b.modelName} · {b.variantName} · {b.colour}</Row>
                <Row label="Booked on">{formatDate(b.bookedOn)}</Row>
                <Row label="Expected delivery">
                  <span className="flex flex-wrap items-center gap-2">
                    {b.expectedDeliveryOn ? formatDate(b.expectedDeliveryOn) : <span className="text-muted-foreground">Not set</span>}
                    {active && canWrite && (
                      <Button variant="link" size="sm" className="h-10 px-0" onClick={() => setAction("delivery")}>
                        <CalendarDays aria-hidden="true" />
                        Change
                      </Button>
                    )}
                  </span>
                </Row>
                {b.chassisNo && (
                  <Row label={b.status === "retailed" ? "Vehicle" : "Booked vehicle"}>
                    <Mono>{b.chassisNo}</Mono>
                    <span className="block text-xs text-muted-foreground">Engine <Mono>{b.engineNo}</Mono></span>
                  </Row>
                )}
                <Row label="Handled by">
                  <span className="flex flex-wrap items-center gap-2">
                    {b.staffName || <span className="text-muted-foreground">Not set</span>}
                    {active && canWrite && (
                      <Button variant="link" size="sm" className="h-10 px-0" onClick={() => setAction("staff")} aria-label="Change who handled it">
                        <Pencil aria-hidden="true" />
                        Change
                      </Button>
                    )}
                  </span>
                </Row>
                {b.status === "cancelled" && <Row label="Cancelled because">{b.cancelReason}</Row>}
              </dl>
              {b.status === "needs_vehicle" && (
                <Text variant="small" tone="muted" className="rounded-md bg-muted px-3 py-2">
                  {available > 0
                    ? "A matching bike is in stock. Block it so it isn't given to another booking."
                    : `No matching bike in stock yet.${canWrite ? " You'll get a notification when one is received." : ""}`}
                </Text>
              )}
              {b.status !== "retailed" && b.status !== "returned" && <MoneySection bookingId={b.id} booking={b} onAction={setMoney} />}
            </SheetBody>
            {active && canWrite && (
              <SheetFooter className="sm:justify-between">
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button variant="ghost" className="text-destructive" onClick={() => setAction("cancel")}>
                    <XCircle aria-hidden="true" />
                    Cancel booking
                  </Button>
                  {b.status === "vehicle_blocked" && (
                    <Button variant="outline" onClick={() => setAction("release")}>
                      <Unlock aria-hidden="true" />
                      Release vehicle
                    </Button>
                  )}
                </div>
                {b.status === "needs_vehicle" ? (
                  <Button onClick={() => setAction("block")} disabled={!available}>
                    <Lock aria-hidden="true" />
                    Block vehicle
                  </Button>
                ) : (
                  <Button onClick={() => setAction("retail")}>
                    <Receipt aria-hidden="true" />
                    Retail
                  </Button>
                )}
              </SheetFooter>
            )}
            {(b.status === "retailed" || b.status === "returned") && sale && (
              <SheetFooter>
                <Button variant="outline" onClick={() => onOpenSale?.(sale.id)}>
                  <FileText aria-hidden="true" />
                  Open sale and paperwork
                </Button>
              </SheetFooter>
            )}
          </SheetContent>
        </Sheet>
      )}
      <MoneyDialogs action={money} onClose={() => setMoney(null)} />
      <BlockVehicleDialog open={action === "block"} onOpenChange={closeAction} booking={b} />
      <BookingReasonDialog
        open={action === "release" || action === "cancel"}
        onOpenChange={closeAction}
        booking={b}
        mode={shownAction === "cancel" ? "cancel" : "release"}
      />
      <DeliveryDateDialog open={action === "delivery"} onOpenChange={closeAction} booking={b} />
      <HandledByDialog open={action === "staff"} onOpenChange={closeAction} booking={b} />
      <RetailDialog open={action === "retail"} onOpenChange={closeAction} booking={b} onRetailed={(id) => { setAction(null); onOpenSale?.(id); }} />
    </>
  );
}
