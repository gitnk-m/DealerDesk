import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/toaster";
import { useCan } from "@/app/use-can";
import { parseQty, qtyHelp } from "@/domain/parts";
import { toISODate } from "@/lib/dates";
import { PartnerDialog } from "@/features/partners/PartnerDialog";
import { VendorPicker } from "@/features/vendors/VendorPicker";
import { VENDOR_CONFIG } from "@/features/vendors/VendorsPage";
import { PartDialog } from "./PartDialog";
import { PartPicker } from "./PartPicker";
import { useParts, usePartChange } from "./queries";

const newLine = (partId = "") => ({ key: crypto.randomUUID(), partId, quantity: "" });
const PARTS_VENDOR = { ...VENDOR_CONFIG, about: "A distributor you buy spare parts from." };

/** One delivery of parts: a vendor, their invoice, a date, and one line per part. Saved together or not at all. */
export function ReceivePartsDialog({ open, onOpenChange }) {
  const { canDo } = useCan();
  const change = usePartChange();
  const { data: parts = [] } = useParts();
  const [vendorId, setVendorId] = React.useState("");
  const [invoiceNo, setInvoiceNo] = React.useState("");
  const [receivedOn, setReceivedOn] = React.useState(new Date());
  const [lines, setLines] = React.useState([newLine()]);
  const [errors, setErrors] = React.useState({});
  const [adding, setAdding] = React.useState(null); // null · "vendor" · key of the line the new part goes on

  React.useEffect(() => {
    if (open) {
      setVendorId("");
      setInvoiceNo("");
      setReceivedOn(new Date());
      setLines([newLine()]);
      setErrors({});
    }
  }, [open]);

  const unitOf = (partId) => parts.find((p) => p.id === partId)?.unit;
  const clear = (key) => setErrors(({ [key]: _, ...rest }) => rest);
  const setLine = (key, changes) => setLines((l) => l.map((x) => (x.key === key ? { ...x, ...changes } : x)));
  const chosen = React.useMemo(() => lines.map((l) => l.partId).filter(Boolean), [lines]);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (!vendorId) found.vendor = "Choose the vendor.";
    if (!invoiceNo.trim()) found.invoice = "Enter the vendor's invoice number.";
    if (!receivedOn) found.date = "Choose the date.";
    for (const l of lines) {
      if (!l.partId) found[`part-${l.key}`] = "Choose the part.";
      if (!parseQty(l.quantity, unitOf(l.partId))) found[`qty-${l.key}`] = qtyHelp(unitOf(l.partId));
    }
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`receive-parts-${first}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) =>
        d.receive({
          vendorId,
          invoiceNo: invoiceNo.trim(),
          receivedOn: toISODate(receivedOn),
          lines: lines.map((l) => ({ partId: l.partId, quantity: parseQty(l.quantity, unitOf(l.partId)) })),
        })
      );
      toast.success(lines.length === 1 ? "1 part added to stock" : `${lines.length} parts added to stock`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
        <DialogContent size="lg">
          <form onSubmit={submit} noValidate className="contents">
            <DialogHeader>
              <DialogTitle>Receive parts</DialogTitle>
              <DialogDescription>One delivery from one vendor. The stock goes up when you save.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <FormField label="Vendor" required error={errors.vendor} id="receive-parts-vendor">
                    <VendorPicker
                      partsFirst value={vendorId} onChange={(v) => { setVendorId(v); clear("vendor"); }}
                      {...(!canDo("receive_bikes") && { placeholder: "No vendors yet", emptyText: "Not on your list. Ask Backoffice or your admin to add it." })}
                    />
                  </FormField>
                  {canDo("receive_bikes") && (
                    <Button type="button" variant="ghost" className="self-start" onClick={() => setAdding("vendor")}>
                      <Plus aria-hidden="true" />
                      Add vendor
                    </Button>
                  )}
                </div>
                <FormField label="Vendor's invoice no." required error={errors.invoice} id="receive-parts-invoice">
                  <Input value={invoiceNo} onChange={(e) => { setInvoiceNo(e.target.value); clear("invoice"); }} maxLength={40} className="font-mono" autoComplete="off" />
                </FormField>
                <FormField label="Received on" required error={errors.date} id="receive-parts-date">
                  <DatePicker value={receivedOn} onChange={(d) => { setReceivedOn(d); clear("date"); }} maxDate={new Date()} clearable={false} />
                </FormField>
              </div>
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2 text-sm font-semibold">
                  Parts in this delivery <span className="font-normal text-muted-foreground">({lines.length})</span>
                </legend>
                {lines.map((l, i) => {
                  const unit = unitOf(l.partId);
                  return (
                    <div key={l.key} className="grid grid-cols-[1fr_auto] gap-3 rounded-md border p-3 sm:grid-cols-[1fr_9rem_auto]">
                      <div className="flex min-w-0 flex-col gap-1.5 max-sm:col-span-2">
                        <FormField label={`Part ${i + 1}`} required error={errors[`part-${l.key}`]} id={`receive-parts-part-${l.key}`}>
                          <PartPicker value={l.partId} exclude={chosen} onChange={(partId) => { setLine(l.key, { partId }); clear(`part-${l.key}`); }} />
                        </FormField>
                        {!l.partId && (
                          <Button type="button" variant="ghost" className="self-start" onClick={() => setAdding(l.key)}>
                            <Plus aria-hidden="true" />
                            Add new part
                          </Button>
                        )}
                      </div>
                      <FormField label={unit ? `Quantity (${unit}s)` : "Quantity"} required error={errors[`qty-${l.key}`]} id={`receive-parts-qty-${l.key}`}>
                        <Input
                          value={l.quantity} inputMode={unit === "litre" ? "decimal" : "numeric"} maxLength={9} autoComplete="off"
                          onChange={(e) => { setLine(l.key, { quantity: e.target.value }); clear(`qty-${l.key}`); }}
                        />
                      </FormField>
                      <Button
                        type="button" variant="ghost" size="icon" className="mt-6" disabled={lines.length === 1} aria-label={`Remove part ${i + 1}`}
                        onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
                <Button type="button" variant="outline" className="self-start" onClick={() => setLines((l) => [...l, newLine()])}>
                  <Plus aria-hidden="true" />
                  Add another part
                </Button>
              </fieldset>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button>
              </DialogClose>
              <Button type="submit" loading={change.isPending}>Add to stock</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <PartnerDialog open={adding === "vendor"} onOpenChange={() => setAdding(null)} config={PARTS_VENDOR} partner={null} onSaved={(v) => { setVendorId(v.id); clear("vendor"); }} />
      <PartDialog open={Boolean(adding) && adding !== "vendor"} onOpenChange={() => setAdding(null)} part={null} onSaved={(id) => { setLine(adding, { partId: id }); clear(`part-${adding}`); }} />
    </>
  );
}
