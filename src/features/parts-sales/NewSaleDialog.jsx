import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { BILL_METHODS, lineAmount, saleQtyError } from "@/domain/partBills";
import { formatQty, parseQty } from "@/domain/parts";
import { toISODate } from "@/lib/dates";
import { formatINR } from "@/lib/utils";
import { PartPicker } from "@/features/parts/PartPicker";
import { useParts } from "@/features/parts/queries";
import { useManualBillNumbers, usePartBillChange, usePartCustomerName } from "./queries";

const newLine = () => ({ key: crypto.randomUUID(), partId: "", quantity: "" });
const METHOD_OPTIONS = Object.entries(BILL_METHODS).map(([value, label]) => ({ value, label }));

/** One counter sale: the customer (or a walk-in), the parts, and how it was paid. onSaved(id) opens the bill. */
export function NewSaleDialog({ open, onOpenChange, onSaved }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <SaleForm onClose={() => onOpenChange(false)} onSaved={onSaved} />}
    </Dialog>
  );
}

function SaleForm({ onClose, onSaved }) {
  const change = usePartBillChange();
  const { data: parts = [] } = useParts();
  const { data: manual = false } = useManualBillNumbers();
  const [v, setV] = React.useState({ mobile: "", name: "", billNo: "", soldOn: new Date(), method: "" });
  const [lines, setLines] = React.useState([newLine()]);
  const [errors, setErrors] = React.useState({});
  const customer = usePartCustomerName(v.mobile);
  const isNew = v.mobile.length === 10 && customer.isSuccess && !customer.data;

  const clear = (key) => setErrors(({ [key]: _, ...rest }) => rest);
  const set = (field) => (value) => {
    setV((s) => ({ ...s, [field]: value }));
    clear(field);
  };
  const setLine = (key, changes) => setLines((l) => l.map((x) => (x.key === key ? { ...x, ...changes } : x)));
  const partOf = (l) => parts.find((p) => p.id === l.partId);
  const amountOf = (l) => {
    const part = partOf(l);
    const qty = part && parseQty(l.quantity, part.unit);
    return qty ? lineAmount(part.price, qty) : 0;
  };
  const total = lines.reduce((t, l) => t + amountOf(l), 0);
  const chosen = React.useMemo(() => lines.map((l) => l.partId).filter(Boolean), [lines]);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (manual && !Number(v.billNo)) found.billNo = "Enter the number on the paper bill.";
    if (v.mobile && !/^[6-9]\d{9}$/.test(v.mobile)) found.mobile = "Enter a 10-digit mobile number, or leave it empty.";
    if (isNew && v.name.trim().length < 2) found.name = "Enter the customer's name.";
    for (const l of lines) {
      if (!l.partId) found[`part-${l.key}`] = "Choose the part.";
      const message = saleQtyError(l.quantity, partOf(l));
      if (message) found[`qty-${l.key}`] = message;
    }
    if (!v.method) found.method = "Choose how it was paid.";
    if (!v.soldOn) found.soldOn = "Choose the date.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`sale-${first}`)?.focus();
      return;
    }
    try {
      const id = await change.mutateAsync((d) =>
        d.sell({
          lines: lines.map((l) => ({ partId: l.partId, quantity: parseQty(l.quantity, partOf(l).unit) })),
          total,
          method: v.method,
          soldOn: toISODate(v.soldOn),
          mobile: v.mobile || null,
          name: v.mobile ? v.name.trim() || null : null,
          billNo: manual ? Number(v.billNo) : null,
        })
      );
      toast.success(`Bill saved: ${formatINR(total)}`);
      onClose();
      onSaved(id);
    } catch (err) {
      if (err.message === "Enter the customer's name.") {
        setErrors({ mobile: "Couldn't check this number. Try again." });
        customer.refetch();
      } else toast.error(err.message);
    }
  }

  return (
    <DialogContent size="lg" onEscapeKeyDown={(e) => change.isPending && e.preventDefault()}>
      <form onSubmit={submit} noValidate className="contents">
        <DialogHeader>
          <DialogTitle>New parts sale</DialogTitle>
          <DialogDescription>One bill, paid in full now. The stock goes down when you save.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {manual && (
              <FormField label="Bill no." required error={errors.billNo} hint="The number printed on the paper bill" id="sale-billNo" className="sm:col-span-2">
                <Input value={v.billNo} onChange={(e) => set("billNo")(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={8} autoComplete="off" />
              </FormField>
            )}
            <FormField
              label="Customer's mobile" optional error={errors.mobile} id="sale-mobile"
              hint={customer.data ? `Customer: ${customer.data}` : isNew ? "New customer" : "Leave empty for a walk-in customer"}
            >
              <Input value={v.mobile} onChange={(e) => set("mobile")(e.target.value.replace(/\D/g, "").slice(0, 10))} type="tel" inputMode="numeric" autoComplete="off" />
            </FormField>
            {isNew && (
              <FormField label="Customer's name" required error={errors.name} id="sale-name">
                <Input value={v.name} onChange={(e) => set("name")(e.target.value)} maxLength={120} autoComplete="off" />
              </FormField>
            )}
          </div>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">
              Parts <span className="font-normal text-muted-foreground">({lines.length})</span>
            </legend>
            {lines.map((l, i) => {
              const part = partOf(l);
              return (
                <div key={l.key} className="grid grid-cols-[1fr_auto] gap-3 rounded-md border p-3 sm:grid-cols-[1fr_9rem_auto]">
                  <div className="min-w-0 max-sm:col-span-2">
                    <FormField
                      label={`Part ${i + 1}`} required error={errors[`part-${l.key}`]} id={`sale-part-${l.key}`}
                      hint={part && `${formatINR(part.price)} for one ${part.unit} · ${part.stock > 0 ? `${formatQty(part.stock, part.unit)} in stock` : "out of stock"}`}
                    >
                      <PartPicker value={l.partId} exclude={chosen} emptyText="Not on your list." onChange={(partId) => { setLine(l.key, { partId }); clear(`part-${l.key}`); clear(`qty-${l.key}`); }} />
                    </FormField>
                  </div>
                  <FormField
                    label={part ? `Quantity (${part.unit}s)` : "Quantity"} required error={errors[`qty-${l.key}`]} id={`sale-qty-${l.key}`}
                    hint={amountOf(l) ? formatINR(amountOf(l)) : undefined}
                  >
                    <Input
                      value={l.quantity} inputMode={part?.unit === "litre" ? "decimal" : "numeric"} maxLength={9} autoComplete="off"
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
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Paid by" required error={errors.method} id="sale-method">
              <SimpleSelect value={v.method} onValueChange={set("method")} options={METHOD_OPTIONS} placeholder="Cash, UPI or card" />
            </FormField>
            <FormField label="Date" required error={errors.soldOn} id="sale-soldOn">
              <DatePicker value={v.soldOn} onChange={set("soldOn")} maxDate={new Date()} clearable={false} />
            </FormField>
          </div>
          <div className="flex items-baseline justify-between border-t pt-4" aria-live="polite">
            <Text className="font-semibold">Total</Text>
            <span className="text-xl font-semibold tabular-nums">{formatINR(total)}</span>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button>
          </DialogClose>
          <Button type="submit" loading={change.isPending}>Save bill</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
