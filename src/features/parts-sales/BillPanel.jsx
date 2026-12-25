import { Copy, Undo2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heading, Mono, Text } from "@/components/ui/typography";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { useAuth } from "@/app/auth";
import { useCan } from "@/app/use-can";
import { ROLE_LABELS } from "@/domain/constants";
import { BILL_METHODS, RETURN_DAYS, billState, billText } from "@/domain/partBills";
import { formatQty } from "@/domain/parts";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { formatDate } from "@/lib/dates";
import { formatINR, formatMobile } from "@/lib/utils";
import { usePartBill } from "./queries";

const STATE = { paid: { label: "Paid", tone: "success" }, part: { label: "Partly returned", tone: "warning" }, returned: { label: "Returned", tone: "neutral" } };
export const BillBadge = ({ bill }) => <Badge variant={STATE[billState(bill)].tone}>{STATE[billState(bill)].label}</Badge>;
export const BILL_STATES = Object.entries(STATE).map(([value, { label }]) => ({ value, label }));

/** One parts bill: its parts, total, returns, and a copy for WhatsApp. */
export function BillPanel({ billId, open, onClose, onReturn }) {
  const { dealer, profile } = useAuth();
  const { canDo } = useCan();
  const { data: b, isLoading, isError, error } = usePartBill(billId);
  const late = b && differenceInCalendarDays(new Date(), parseISO(b.soldOn)) > RETURN_DAYS && profile.role !== "admin";

  async function copy() {
    try {
      await navigator.clipboard.writeText(billText(b, dealer.name, { money: formatINR, date: formatDate }));
      toast.success("Bill copied. Paste it into WhatsApp.");
    } catch {
      toast.error("Couldn't copy the bill. Try again.");
    }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{b ? `Bill ${b.number}` : "Parts bill"}</SheetTitle>
          <SheetDescription>{b ? `${b.customerName ?? "Walk-in customer"}${b.customerMobile ? ` · ${formatMobile(b.customerMobile)}` : ""}` : isLoading ? "Loading…" : "Not found"}</SheetDescription>
          {b && <div className="mt-1"><BillBadge bill={b} /></div>}
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          {isLoading && <Skeleton className="h-40 w-full" />}
          {isError && <Text variant="small" tone="danger">{error.message}</Text>}
          {b && (
            <>
              <Text variant="small" tone="muted">
                {formatDate(b.soldOn)} · paid by {BILL_METHODS[b.method]}{ROLE_LABELS[b.createdByRole] ? ` · by ${ROLE_LABELS[b.createdByRole]}` : ""}
              </Text>
              <section aria-label="Parts sold">
                <ul className="rounded-md border">
                  {b.lines.map((l) => (
                    <li key={l.partId} className="flex items-start justify-between gap-3 border-b px-3 py-2.5 text-sm">
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="font-medium">{l.name} <Mono className="text-xs font-normal text-muted-foreground">{l.partNo}</Mono></span>
                        <span className="text-xs text-muted-foreground">{formatQty(l.quantity, l.unit)} × {formatINR(l.price)}</span>
                        {l.returned > 0 && <span className="text-xs text-muted-foreground">{formatQty(l.returned, l.unit)} returned</span>}
                      </span>
                      <span className="whitespace-nowrap tabular-nums">{formatINR(l.amount)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between gap-3 px-3 py-2.5 font-semibold"><span>Total</span><span className="tabular-nums">{formatINR(b.total)}</span></li>
                </ul>
              </section>
              {b.returns.length > 0 && (
                <section aria-labelledby="bill-returns" className="flex flex-col gap-3">
                  <Heading level={3} id="bill-returns">Returns</Heading>
                  <ul className="rounded-md border">
                    {b.returns.map((r) => (
                      <li key={r.id} className="flex items-start justify-between gap-3 border-b px-3 py-2.5 text-sm last:border-b-0">
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="font-medium">{r.lines.map((l) => `${l.name}, ${formatQty(l.quantity, l.unit)}`).join("; ")}</span>
                          <span className="text-xs break-words text-muted-foreground">
                            {formatDate(r.returnedOn)} · by {BILL_METHODS[r.method]}{ROLE_LABELS[r.createdByRole] ? ` · by ${ROLE_LABELS[r.createdByRole]}` : ""} · {r.reason}
                          </span>
                        </span>
                        <span className="whitespace-nowrap tabular-nums">− {formatINR(r.total)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {late && canDo("parts_sell") && !b.fullyReturned && (
                <Text variant="small" tone="muted">Parts could be returned within {RETURN_DAYS} days. Ask your admin if some must still come back.</Text>
              )}
            </>
          )}
        </SheetBody>
        {b && (
          <SheetFooter>
            {canDo("parts_sell") && !b.fullyReturned && !late && <Button variant="outline" onClick={() => onReturn(b)}><Undo2 aria-hidden="true" />Return parts</Button>}
            <Button variant="outline" onClick={copy}><Copy aria-hidden="true" />Copy bill</Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
