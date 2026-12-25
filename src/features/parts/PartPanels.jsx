import * as React from "react";
import { EyeOff, Eye, IndianRupee, Pencil, Scale, XCircle } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heading, Mono, Text } from "@/components/ui/typography";
import { Skeleton } from "@/components/ui/skeleton";
import { useCan } from "@/app/use-can";
import { ROLE_LABELS } from "@/domain/constants";
import { CATEGORIES, MOVEMENTS, formatQty, stockState } from "@/domain/parts";
import { useCatalogue } from "@/features/catalogue/queries";
import { formatDate } from "@/lib/dates";
import { cn, formatINR } from "@/lib/utils";
import { useLastDefined } from "@/lib/use-last-defined";
import { usePartHistory, usePartReceipt } from "./queries";

const STOCK = { ok: { label: "In stock", tone: "success" }, low: { label: "Low stock", tone: "warning" }, out: { label: "Out of stock", tone: "destructive" } };
export const StockBadge = ({ part }) => {
  const s = part.hidden ? { label: "Hidden", tone: "neutral" } : STOCK[stockState(part)];
  return <Badge variant={s.tone} dot>{s.label}</Badge>;
};

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 border-b py-2.5 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  );
}

function History({ part }) {
  const { data: rows = [], isLoading, isError, error } = usePartHistory(part.id);
  const [all, setAll] = React.useState(false);
  if (isLoading) return <Skeleton className="h-28 w-full" />;
  if (isError) return <Text variant="small" tone="danger">{error.message}</Text>;
  if (!rows.length) return <Text variant="small" tone="muted">Nothing yet. Stock comes in when parts are received.</Text>;
  return (
    <>
      <ul aria-label="Stock history" className="rounded-md border">
        {(all ? rows : rows.slice(0, 15)).map((m) => (
          <li key={m.id} className="flex items-start justify-between gap-3 border-b px-3 py-2.5 last:border-b-0">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium">{MOVEMENTS[m.kind]}</span>
              <span className="text-xs text-muted-foreground">
                {[formatDate(new Date(m.createdAt)), m.vendorName, m.invoiceNo && `invoice ${m.invoiceNo}`, m.billNo && `bill ${m.billNo}`, m.jobCardNo && `job card JC-${m.jobCardNo}`, m.bikeNo, m.customerName, ROLE_LABELS[m.createdByRole] && `by ${ROLE_LABELS[m.createdByRole]}`].filter(Boolean).join(" · ")}
              </span>
              {m.note && <span className="text-xs break-words text-muted-foreground">{m.note}</span>}
            </span>
            <span className="flex flex-col items-end whitespace-nowrap tabular-nums">
              <span className={cn("text-sm font-semibold", m.quantity > 0 ? "text-success-foreground" : "text-destructive")}>{m.quantity > 0 ? "+" : "−"} {Math.abs(m.quantity).toLocaleString("en-IN")}</span>
              <span className="text-xs text-muted-foreground">{Number(m.stockAfter).toLocaleString("en-IN")} in stock</span>
            </span>
          </li>
        ))}
      </ul>
      {!all && rows.length > 15 && <Button variant="outline" className="self-start" onClick={() => setAll(true)}>Show all {rows.length}</Button>}
    </>
  );
}

/** One part: details, models it fits and its stock history. */
export function PartPanel({ part: current, open, onClose, onEdit, onPrice, onAdjust, onHide, onShow }) {
  const { canDo } = useCan();
  const part = useLastDefined(current);
  const { data: makers = [] } = useCatalogue();
  if (!part) return null;
  const models = makers.flatMap((m) => m.models.filter((x) => part.modelIds.includes(x.id)).map((x) => `${m.name} ${x.name}`));
  const manage = canDo("parts_manage");
  const priceOnly = !manage && canDo("parts_price") && !part.hidden; // the Edit form has the price too
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{part.name}</SheetTitle>
          <SheetDescription className="font-mono">{part.partNo}</SheetDescription>
          <div className="mt-1"><StockBadge part={part} /></div>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          <dl>
            <Row label="Stock"><strong>{formatQty(part.stock, part.unit)}</strong></Row>
            <Row label="Selling price">{formatINR(part.price)} for one {part.unit}</Row>
            <Row label="Reorder level">{part.reorderLevel == null ? "Not set" : formatQty(part.reorderLevel, part.unit)}</Row>
            <Row label="Rack or bin">{part.location ?? "Not set"}</Row>
            <Row label="Category">{CATEGORIES[part.category]}</Row>
            <Row label="Fits">{part.modelIds.length ? models.join(", ") || "Models no longer in your catalogue" : "All models"}</Row>
          </dl>
          <section aria-labelledby="part-history" className="flex flex-col gap-3">
            <Heading level={3} id="part-history">Stock history</Heading>
            {open && <History key={part.id} part={part} />}
          </section>
        </SheetBody>
        {(manage || priceOnly || canDo("parts_adjust")) && (
          <SheetFooter className="flex-wrap">
            {manage && (part.hidden
              ? <Button variant="ghost" onClick={() => onShow(part)}><Eye aria-hidden="true" />Show again</Button>
              : <Button variant="ghost" onClick={() => onHide(part)}><EyeOff aria-hidden="true" />Hide</Button>)}
            {canDo("parts_adjust") && <Button variant="outline" onClick={() => onAdjust(part)}><Scale aria-hidden="true" />Adjust stock</Button>}
            {manage && <Button variant="outline" onClick={() => onEdit(part)}><Pencil aria-hidden="true" />Edit</Button>}
            {priceOnly && <Button variant="outline" onClick={() => onPrice(part)}><IndianRupee aria-hidden="true" />Change price</Button>}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** One parts receipt with its lines. */
export function ReceiptPanel({ receiptId, open, onClose, onCancel }) {
  const { canDo } = useCan();
  const { data: r, isLoading, isError, error } = usePartReceipt(receiptId);
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{r ? r.vendorName : "Parts receipt"}</SheetTitle>
          <SheetDescription>{r ? `Invoice ${r.invoiceNo}` : isLoading ? "Loading…" : "Not found"}</SheetDescription>
          {r?.cancelledAt && <div className="mt-1"><Badge variant="destructive">Cancelled</Badge></div>}
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          {isLoading && <Skeleton className="h-40 w-full" />}
          {isError && <Text variant="small" tone="danger">{error.message}</Text>}
          {r && (
            <>
              <dl>
                <Row label="Received on">{formatDate(r.receivedOn)}</Row>
                <Row label="Entered by">{ROLE_LABELS[r.createdByRole] ?? "Not known"}</Row>
                {r.cancelledAt && <Row label="Cancelled because">{r.cancelReason}</Row>}
              </dl>
              <section aria-labelledby="receipt-lines" className="flex flex-col gap-3">
                <Heading level={3} id="receipt-lines">Parts</Heading>
                <ul className="rounded-md border">
                  {r.lines.map((l) => (
                    <li key={l.partId} className="flex items-baseline justify-between gap-3 border-b px-3 py-2.5 text-sm last:border-b-0">
                      <span className="min-w-0">{l.name} <Mono className="text-xs text-muted-foreground">{l.partNo}</Mono></span>
                      <span className="font-semibold whitespace-nowrap">{formatQty(l.quantity, l.unit)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </SheetBody>
        {r && !r.cancelledAt && canDo("parts_adjust") && (
          <SheetFooter><Button variant="outline" onClick={() => onCancel(r)}><XCircle aria-hidden="true" />Cancel receipt</Button></SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
