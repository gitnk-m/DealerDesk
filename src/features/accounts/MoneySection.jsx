import * as React from "react";
import { Pencil, Plus, Undo2, XCircle } from "lucide-react";
import { useCan } from "@/app/use-can";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heading, Text } from "@/components/ui/typography";
import { RowActions } from "@/components/ui/data-table";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/domain/constants";
import { METHODS, PRICE_FIELDS } from "@/domain/money";
import { formatDate } from "@/lib/dates";
import { cn, formatINR } from "@/lib/utils";
import { MoneyLine } from "./PriceFields";
import { paymentName } from "./MoneyDialogs";
import { useBalance, usePayments } from "./queries";

function PaymentRow({ payment: p, canCancel, onCancel }) {
  const cancelled = Boolean(p.cancelledAt);
  return (
    <li className="flex items-start gap-2 border-b py-2.5 pr-1 pl-3 last:border-b-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
          <span className={cn(cancelled && "text-muted-foreground line-through")}>{paymentName(p)}</span>
          {cancelled && <Badge>Cancelled</Badge>}
        </span>
        <span className="text-xs text-muted-foreground">
          {[formatDate(p.paidOn), METHODS[p.method], p.party === "financier" && "Financier", ROLE_LABELS[p.createdByRole] && `by ${ROLE_LABELS[p.createdByRole]}`].filter(Boolean).join(" · ")}
        </span>
        {p.note && <span className="text-xs break-words text-muted-foreground">{p.note}</span>}
        {cancelled && <span className="text-xs break-words text-muted-foreground">Cancelled: {p.cancelReason}</span>}
      </span>
      <span className={cn("pt-px text-sm font-semibold whitespace-nowrap tabular-nums", cancelled && "font-normal text-muted-foreground line-through")}>
        {p.kind === "receipt" ? "" : "− "}{formatINR(p.amount)}
      </span>
      {canCancel && !cancelled ? (
        <RowActions label={`Actions for ${paymentName(p)}`} actions={[{ label: "Cancel it", icon: XCircle, destructive: true, onSelect: () => onCancel(p) }]} />
      ) : (
        <span aria-hidden="true" className="w-2 shrink-0" />
      )}
    </li>
  );
}

/**
 * Price, payments and balance of a booking or its sale. The forms open through onAction (see MoneyDialogs),
 * because the panel steps aside while one is open.
 */
export function MoneySection({ bookingId, booking, sale, onAction }) {
  const { canDo } = useCan();
  const { data: b, isLoading, isError, error } = useBalance(bookingId);
  const { data: payments = [], isLoading: listLoading } = usePayments(bookingId);
  const accounts = canDo("accounts");

  if (isLoading || listLoading) return <Skeleton className="h-28 w-full" />;
  if (isError || !b) return <Text variant="small" tone="danger">{error?.message ?? "Couldn't load the payments."}</Text>;

  const open = booking ? ["needs_vehicle", "vehicle_blocked"].includes(booking.status) : false;
  const activeSale = sale?.status === "active";
  const priced = sale && sale.onRoadPrice != null;
  const due = b.customerDue + b.financierDue;
  const refund = b.customerRefund + b.financierRefund;
  const finance = sale?.paymentMethod === "finance";
  const canAdd = open ? canDo("advances") : activeSale && accounts && due > 0;

  return (
    <section aria-labelledby="money-heading" className="flex flex-col gap-3">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <Heading level={3} id="money-heading">{sale ? "Price and payments" : "Payments"}</Heading>
          {due > 0 && <Badge variant="warning" dot>{formatINR(due)} due</Badge>}
          {refund > 0 && <Badge variant="warning" dot>Refund pending</Badge>}
          {priced && activeSale && due === 0 && refund === 0 && <Badge variant="success" dot>Paid in full</Badge>}
        </span>
        {priced && activeSale && accounts && (
          <Button variant="outline" onClick={() => onAction({ type: "amounts", sale })}>
            <Pencil aria-hidden="true" />
            Change amounts
          </Button>
        )}
      </div>

      {sale && !priced && (
        <div className="flex flex-col items-start gap-3 rounded-md border border-dashed px-3 py-3">
          <Text variant="small" tone="muted">Amounts not recorded. This sale is left out of balances.</Text>
          {activeSale && accounts && (
            <Button variant="outline" onClick={() => onAction({ type: "amounts", sale })}>
              <Plus aria-hidden="true" />
              Add amounts
            </Button>
          )}
        </div>
      )}

      {priced && (
        <dl className="rounded-md border px-3 py-1.5">
          {PRICE_FIELDS.map((f) => (sale[f.key] > 0 || f.required) && <MoneyLine key={f.key} label={f.label} amount={sale[f.key]} minus={f.key === "discountAmount"} />)}
          <MoneyLine label="On-road price" amount={sale.onRoadPrice} strong className="border-t" />
          {sale.exchangeAmount > 0 && <MoneyLine label="Exchange" amount={sale.exchangeAmount} minus />}
          {finance && <MoneyLine label="Down payment" amount={sale.downPayment} />}
          {finance && <MoneyLine label={`Finance amount · ${sale.financierName}`} amount={sale.financeAmount} />}
          {activeSale && <MoneyLine label={finance ? "Customer's balance due" : "Balance due"} amount={b.customerDue} strong className="border-t" />}
          {activeSale && finance && <MoneyLine label="Financier's balance due" amount={b.financierDue} strong />}
        </dl>
      )}

      {payments.length > 0 ? (
        <ul aria-label="Receipts and refunds" className="rounded-md border">
          {payments.map((p) => <PaymentRow key={p.id} payment={p} canCancel={accounts} onCancel={(payment) => onAction({ type: "cancel", payment })} />)}
        </ul>
      ) : (
        (open || priced) && <Text variant="small" tone="muted">{open ? "No advance taken." : "No payments yet."}</Text>
      )}

      {refund > 0 && (
        <Text variant="small" className="rounded-md bg-muted px-3 py-2">
          To be paid back: {[b.customerRefund > 0 && `${formatINR(b.customerRefund)} to the customer`, b.financierRefund > 0 && `${formatINR(b.financierRefund)} to ${b.financierName}`].filter(Boolean).join(", and ")}.
          {b.closed && b.exchangeAmount > 0 && ` The old bike or its exchange value (${formatINR(b.exchangeAmount)}) is settled outside the app.`}
        </Text>
      )}

      {(canAdd || (accounts && refund > 0)) && (
        <div className="flex flex-wrap gap-2">
          {canAdd && (
            <Button variant="outline" onClick={() => onAction({ type: "payment", balance: b })}>
              <Plus aria-hidden="true" />
              {open ? "Add advance" : "Add payment"}
            </Button>
          )}
          {accounts && refund > 0 && (
            <Button variant="outline" onClick={() => onAction({ type: "refund", balance: b })}>
              <Undo2 aria-hidden="true" />
              Record refund
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
