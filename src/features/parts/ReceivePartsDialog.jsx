import * as React from "react";
import { Plus } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { useCan } from "@/app/use-can";
import { parseQty, qtyHelp } from "@/domain/parts";
import { toISODate } from "@/lib/dates";
import { PartnerDialog } from "@/features/partners/PartnerDialog";
import { VendorPicker } from "@/features/vendors/VendorPicker";
import { VENDOR_CONFIG } from "@/features/vendors/VendorsPage";
import { PartDialog } from "./PartDialog";
import { PartLineList, PartLinesForm, PartSearch, usePartLines } from "./PartLines";
import { useParts, usePartChange } from "./queries";

const PARTS_VENDOR = { ...VENDOR_CONFIG, about: "A distributor you buy spare parts from." };
const checkQty = (text, part) => (parseQty(text, part.unit) ? "" : qtyHelp(part.unit));

/** One delivery of parts: a vendor, their invoice, a date, and one row per part. Saved together or not at all. */
export function ReceivePartsDialog({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <ReceiveForm onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function ReceiveForm({ onClose }) {
  const { canDo } = useCan();
  const change = usePartChange();
  const { data: parts = [], isLoading } = useParts();
  const lines = usePartLines(parts, checkQty);
  const searchRef = React.useRef(null);
  const [v, setV] = React.useState({ vendor: "", invoice: "", date: new Date() });
  const [errors, setErrors] = React.useState({});
  const [adding, setAdding] = React.useState(null); // null | "vendor" | "part"
  const count = lines.rows.length;
  const editPrice = canDo("parts_price");
  const changed = editPrice ? lines.rows.filter((r) => r.newPrice) : [];
  const priceText = changed.length === 1 ? "1 new price" : `${changed.length} new prices`;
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
    if (!v.vendor) found.vendor = "Choose the vendor.";
    if (!v.invoice.trim()) found.invoice = "Enter the vendor's invoice number.";
    if (!v.date) found.date = "Choose the date.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`receive-parts-${first}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) =>
        d.receive({
          vendorId: v.vendor,
          invoiceNo: v.invoice.trim(),
          receivedOn: toISODate(v.date),
          lines: lines.rows.map((r) => ({ partId: r.partId, quantity: r.qty })),
          prices: changed.map((r) => ({ partId: r.partId, oldPrice: r.part.price, price: r.newPrice })),
        })
      );
      toast.success(`${count === 1 ? "1 part" : `${count} parts`} added to stock${changed.length ? `, ${priceText}` : ""}`);
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <>
      <PartLinesForm
        title="Receive parts" description="One delivery from one vendor. Search a part, press Enter, type how many came, then check the price."
        nextLabel="Next: vendor and invoice" saveLabel="Add to stock" saving={change.isPending} dirty={count > 0} onNext={checkParts} onSave={save}
        list={
          <>
            <div className="flex flex-col gap-2 md:flex-row md:items-start">
              <div className="flex-1">
                <PartSearch ref={searchRef} id="receive-parts-search" parts={parts} lines={lines} emptyText={isLoading ? "Loading the parts…" : "Not on your list. Use Add new part."} error={count ? "" : errors.parts} />
              </div>
              <Button type="button" variant="outline" className="max-md:self-start" onClick={() => setAdding("part")}><Plus aria-hidden="true" />Add new part</Button>
            </div>
            <PartLineList lines={lines} searchRef={searchRef} editPrice={editPrice} emptyText="Type a part number or name above. The parts of this delivery show here." />
          </>
        }
        details={
          <>
            <div className="flex flex-col gap-1.5">
              <FormField label="Vendor" required error={errors.vendor} id="receive-parts-vendor">
                <VendorPicker
                  partsFirst value={v.vendor} onChange={set("vendor")}
                  {...(!canDo("receive_bikes") && { placeholder: "No vendors yet", emptyText: "Not on your list. Ask Backoffice or your admin to add it." })}
                />
              </FormField>
              {canDo("receive_bikes") && (
                <Button type="button" variant="ghost" className="self-start" onClick={() => setAdding("vendor")}><Plus aria-hidden="true" />Add vendor</Button>
              )}
            </div>
            <FormField label="Vendor's invoice no." required error={errors.invoice} id="receive-parts-invoice">
              <Input value={v.invoice} onChange={(e) => set("invoice")(e.target.value)} maxLength={40} className="font-mono" autoComplete="off" />
            </FormField>
            <FormField label="Received on" required error={errors.date} id="receive-parts-date">
              <DatePicker value={v.date} onChange={set("date")} maxDate={new Date()} clearable={false} />
            </FormField>
          </>
        }
        summary={<Text variant="small" tone="muted" aria-live="polite">{count === 1 ? "1 part in this delivery" : `${count} parts in this delivery`}{changed.length > 0 && ` · ${priceText}`}</Text>}
      />
      <PartnerDialog open={adding === "vendor"} onOpenChange={() => setAdding(null)} config={PARTS_VENDOR} partner={null} onSaved={(x) => set("vendor")(x.id)} />
      <PartDialog open={adding === "part"} onOpenChange={() => setAdding(null)} part={null} onSaved={(id) => lines.add(id)} />
    </>
  );
}
