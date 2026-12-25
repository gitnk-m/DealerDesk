import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SimpleSelect } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";
import { ADJUST_KINDS, MOVEMENTS, formatQty, parseQty, qtyHelp } from "@/domain/parts";
import { useLastDefined } from "@/lib/use-last-defined";
import { usePartChange } from "./queries";

const KIND_OPTIONS = ADJUST_KINDS.map((value) => ({ value, label: MOVEMENTS[value] }));

/** Admin: correct the stock of a part. A count takes what is on the shelf; the other reasons take how many went. */
export function AdjustStockDialog({ open, onOpenChange, part: current }) {
  const part = useLastDefined(current);
  const change = usePartChange();
  const [v, setV] = React.useState({ kind: "count", quantity: "", note: "" });
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (open) {
      setV({ kind: "count", quantity: "", note: "" });
      setError("");
    }
  }, [open]);
  if (!part) return null;
  const counting = v.kind === "count";
  const qty = parseQty(v.quantity, part.unit);
  const after = qty == null ? null : counting ? qty : part.stock - qty;

  async function submit(e) {
    e.preventDefault();
    const message = qty == null || (!counting && qty === 0) ? qtyHelp(part.unit) : after < 0 ? `Only ${formatQty(part.stock, part.unit)} in stock.` : after === part.stock ? "This is already the stock shown." : "";
    setError(message);
    if (message) {
      document.getElementById("adjust-quantity")?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) => d.adjust(part.id, { kind: v.kind, quantity: qty, note: v.note.trim() || null }));
      toast.success(`Stock of ${part.name} changed`);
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
            <DialogTitle>Adjust stock</DialogTitle>
            <DialogDescription>{part.name}. The app shows {formatQty(part.stock, part.unit)}.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormField label="Reason" required id="adjust-kind">
              <SimpleSelect value={v.kind} onValueChange={(kind) => { setV((s) => ({ ...s, kind })); setError(""); }} options={KIND_OPTIONS} />
            </FormField>
            <FormField
              label={counting ? "Counted on the shelf" : "How many"} required error={error} id="adjust-quantity"
              hint={after != null && after >= 0 ? `Stock will be ${formatQty(after, part.unit)}` : undefined}
            >
              <Input value={v.quantity} onChange={(e) => { const quantity = e.target.value; setV((s) => ({ ...s, quantity })); setError(""); }} inputMode="decimal" maxLength={9} autoComplete="off" />
            </FormField>
            <FormField label="Note" optional id="adjust-note">
              <Input value={v.note} onChange={(e) => { const note = e.target.value; setV((s) => ({ ...s, note })); }} maxLength={300} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button></DialogClose>
            <Button type="submit" loading={change.isPending}>Save stock</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Admin: cancel a wrong parts receipt, with a reason. */
export function CancelReceiptDialog({ open, onOpenChange, receipt }) {
  const change = usePartChange();
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (open) {
      setReason("");
      setError("");
    }
  }, [open]);
  if (!receipt) return null;
  async function submit(e) {
    e.preventDefault();
    if (!reason.trim()) {
      setError("Give a reason. It is kept in the activity log.");
      document.getElementById("cancel-receipt-reason")?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) => d.cancelReceipt(receipt.id, reason.trim()));
      toast.success("Receipt cancelled");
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
            <DialogTitle>Cancel this receipt?</DialogTitle>
            <DialogDescription>Invoice {receipt.invoiceNo} from {receipt.vendorName}. Its parts leave your stock. This can't be undone.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormField label="Reason" required error={error} hint="For example: wrong vendor chosen." id="cancel-receipt-reason">
              <Textarea value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} maxLength={300} autoFocus />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>Keep receipt</Button></DialogClose>
            <Button type="submit" variant="destructive" loading={change.isPending}>Cancel receipt</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
