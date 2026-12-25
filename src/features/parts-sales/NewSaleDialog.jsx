import * as React from "react";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ChoiceButtons } from "@/components/ui/radio-group";
import { FieldGroup, FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/toaster";
import { BILL_METHODS, lineAmount, saleQtyError } from "@/domain/partBills";
import { toISODate } from "@/lib/dates";
import { formatINR } from "@/lib/utils";
import { PartLineList, PartLinesForm, PartSearch, usePartLines } from "@/features/parts/PartLines";
import { useParts } from "@/features/parts/queries";
import { useManualBillNumbers, usePartBillChange, usePartCustomerName } from "./queries";

const METHOD_OPTIONS = Object.entries(BILL_METHODS).map(([value, label]) => ({ value, label }));
const amountOf = (r) => (r.qty ? lineAmount(r.part.price, r.qty) : 0);

/** One counter sale: the parts, the customer (or a walk-in), and how it was paid. onSaved(id) opens the bill. */
export function NewSaleDialog({ open, onOpenChange, onSaved }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <SaleForm onClose={() => onOpenChange(false)} onSaved={onSaved} />}
    </Dialog>
  );
}

function SaleForm({ onClose, onSaved }) {
  const change = usePartBillChange();
  const { data: parts = [], isLoading } = useParts();
  const { data: manual = false } = useManualBillNumbers();
  const lines = usePartLines(parts, saleQtyError);
  const searchRef = React.useRef(null);
  const [v, setV] = React.useState({ mobile: "", name: "", billNo: "", soldOn: new Date(), method: "" });
  const [errors, setErrors] = React.useState({});
  const customer = usePartCustomerName(v.mobile);
  const isNew = v.mobile.length === 10 && customer.isSuccess && !customer.data;
  const total = lines.rows.reduce((t, r) => t + amountOf(r), 0);
  const count = lines.rows.length;

  const set = (field) => (value) => {
    setV((s) => ({ ...s, [field]: value }));
    setErrors(({ [field]: _, ...rest }) => rest);
  };

  function checkParts() {
    if (!count) {
      setErrors((e) => ({ ...e, parts: "Add at least one part." }));
      searchRef.current?.focus();
      return false;
    }
    return lines.validate();
  }

  async function save() {
    const found = {};
    if (manual && !Number(v.billNo)) found.billNo = "Enter the number on the paper bill.";
    if (v.mobile && !/^[6-9]\d{9}$/.test(v.mobile)) found.mobile = "Enter a 10-digit mobile number, or leave it empty.";
    if (isNew && v.name.trim().length < 2) found.name = "Enter the customer's name.";
    if (!v.soldOn) found.soldOn = "Choose the date.";
    if (!v.method) found.method = "Choose how it was paid.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`sale-${first}`)?.focus();
      return;
    }
    try {
      const id = await change.mutateAsync((d) =>
        d.sell({
          lines: lines.rows.map((r) => ({ partId: r.partId, quantity: r.qty })),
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
    <PartLinesForm
      title="New parts sale" description="Search a part and press Enter. It drops into the list."
      nextLabel="Next: customer and payment" saveLabel="Save bill" saving={change.isPending} dirty={count > 0} onNext={checkParts} onSave={save}
      list={
        <>
          <PartSearch ref={searchRef} id="sale-parts" parts={parts} lines={lines} counter emptyText={isLoading ? "Loading the parts…" : "Not on your list."} error={count ? "" : errors.parts} />
          <PartLineList lines={lines} searchRef={searchRef} amountOf={amountOf} emptyText="Type a part number or name above. The parts of this bill show here." />
        </>
      }
      details={
        <>
          {manual && (
            <FormField label="Bill no." required error={errors.billNo} hint="The number printed on the paper bill" id="sale-billNo">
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
          <FormField label="Date" required error={errors.soldOn} id="sale-soldOn">
            <DatePicker value={v.soldOn} onChange={set("soldOn")} maxDate={new Date()} clearable={false} />
          </FormField>
          <FieldGroup legend="Paid by" required error={errors.method}>
            <ChoiceButtons id="sale-method" aria-label="Paid by" options={METHOD_OPTIONS} value={v.method} onChange={set("method")} />
          </FieldGroup>
        </>
      }
      summary={
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-muted-foreground">{count === 1 ? "1 part" : `${count} parts`}</span>
          <span className="flex items-baseline gap-2" aria-live="polite">
            <span className="font-semibold">Total</span>
            <span className="font-display text-2xl font-bold tabular-nums">{formatINR(total)}</span>
          </span>
        </div>
      }
    />
  );
}
