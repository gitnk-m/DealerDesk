import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";
import { BILL_METHODS, canComeBack, returnAmount } from "@/domain/partBills";
import { formatQty, parseQty, qtyHelp } from "@/domain/parts";
import { formatINR } from "@/lib/utils";
import { usePartBillChange } from "./queries";

const METHOD_OPTIONS = Object.entries(BILL_METHODS).map(([value, label]) => ({ value, label }));

/** Take back some or all parts of a bill. The database works out the money from the amounts on the bill. */
export function ReturnDialog({ open, onOpenChange, bill }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && bill && <ReturnForm bill={bill} onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function ReturnForm({ bill, onClose }) {
  const change = usePartBillChange();
  const lines = bill.lines.filter((l) => canComeBack(l) > 0);
  const [qty, setQty] = React.useState({});
  const [reason, setReason] = React.useState("");
  const [method, setMethod] = React.useState(bill.method);
  const [errors, setErrors] = React.useState({});
  const clear = (key) => setErrors(({ [key]: _, any: _any, ...rest }) => rest);

  const back = lines.map((l) => ({ l, q: parseQty(qty[l.partId] ?? "", l.unit) })).filter((x) => x.q);
  const total = back.reduce((t, { l, q }) => t + returnAmount(l, q), 0);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    for (const l of lines) {
      const text = (qty[l.partId] ?? "").trim();
      if (!text) continue;
      const q = parseQty(text, l.unit);
      if (q == null) found[l.partId] = qtyHelp(l.unit);
      else if (q > canComeBack(l)) found[l.partId] = `Only ${formatQty(canComeBack(l), l.unit)} can come back.`;
    }
    if (!Object.keys(found).length && !back.length) found[lines[0].partId] = "Enter how many came back.";
    if (!reason.trim()) found.reason = "Give the reason for the return.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`return-${first}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) => d.takeBack(bill.id, { lines: back.map(({ l, q }) => ({ partId: l.partId, quantity: q })), method, reason: reason.trim() }));
      toast.success(`Parts are back in stock. Give back ${formatINR(total)}.`);
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <DialogContent>
      <form onSubmit={submit} noValidate className="contents">
        <DialogHeader>
          <DialogTitle>Return parts</DialogTitle>
          <DialogDescription>Bill {bill.number}, {bill.customerName ?? "walk-in customer"}. The parts go back into stock.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Button type="button" variant="outline" className="self-start" onClick={() => { setQty(Object.fromEntries(lines.map((l) => [l.partId, String(canComeBack(l))]))); setErrors({}); }}>
            Everything came back
          </Button>
          {lines.map((l) => (
            <FormField key={l.partId} label={l.name} error={errors[l.partId]} hint={`Up to ${formatQty(canComeBack(l), l.unit)}, ${formatINR(l.price)} for one ${l.unit}`} id={`return-${l.partId}`}>
              <Input
                value={qty[l.partId] ?? ""} placeholder="0" inputMode={l.unit === "litre" ? "decimal" : "numeric"} maxLength={9} autoComplete="off"
                onChange={(e) => { const value = e.target.value; setQty((s) => ({ ...s, [l.partId]: value })); clear(l.partId); }}
              />
            </FormField>
          ))}
          <FormField label="Reason" required error={errors.reason} id="return-reason">
            <Input value={reason} onChange={(e) => { setReason(e.target.value); clear("reason"); }} maxLength={300} placeholder="For example: wrong size" />
          </FormField>
          <FormField label="Money given back by" required id="return-method">
            <SimpleSelect value={method} onValueChange={setMethod} options={METHOD_OPTIONS} />
          </FormField>
          <div className="flex items-baseline justify-between border-t pt-4" aria-live="polite">
            <span className="font-semibold">To give back</span>
            <span className="text-xl font-semibold tabular-nums">{formatINR(total)}</span>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={change.isPending}>Go back</Button>
          </DialogClose>
          <Button type="submit" loading={change.isPending}>Take parts back</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
