import * as React from "react";
import { Plus } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, FieldGroup } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { Heading, Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { useAuth } from "@/app/auth";
import { toISODate } from "@/lib/dates";
import { PartnerDialog } from "@/features/partners/PartnerDialog";
import { FINANCIER_CONFIG } from "@/features/financiers/FinanciersPage";
import { useCustomers } from "@/features/enquiries/queries";
import { FinancierPicker } from "./FinancierPicker";
import { useRetailChange, useRetails } from "./queries";
import { SaleDetailsSections, detailsFrom, validateDetails, toDetails, lastRtoCode, DETAIL_FIELDS } from "./DetailsFields";

const ORDER = ["invoice", "date", "financier", ...DETAIL_FIELDS];

/**
 * Retail a booking with a blocked vehicle: invoice no., date, how the customer paid, and the customer and nominee
 * details (pre-filled from the customer and the last RTO code). No amounts.
 */
export function RetailDialog({ open, onOpenChange, booking, onRetailed }) {
  const { profile } = useAuth();
  const change = useRetailChange();
  const { data: customers = [] } = useCustomers();
  const { data: sales = [] } = useRetails();
  const customer = booking ? customers.find((c) => c.id === booking.customerId) : null;
  const [details, setDetails] = React.useState(() => detailsFrom(null, null));
  const filledFrom = React.useRef(null);
  const [invoiceNo, setInvoiceNo] = React.useState("");
  const [retailDate, setRetailDate] = React.useState(new Date());
  const [method, setMethod] = React.useState("cash");
  const [financierId, setFinancierId] = React.useState("");
  const [errors, setErrors] = React.useState({});
  const [addingFinancier, setAddingFinancier] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setInvoiceNo("");
      setRetailDate(new Date());
      setMethod("cash");
      setFinancierId("");
      setErrors({});
      setDetails(detailsFrom(customer, null, lastRtoCode(sales)));
      filledFrom.current = customer?.id ?? null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The customer list may arrive after the dialog opens: fill in what it knows, once.
  React.useEffect(() => {
    if (open && customer && filledFrom.current !== customer.id) {
      filledFrom.current = customer.id;
      setDetails((d) => ({ ...detailsFrom(customer, null, d.rtoCode || lastRtoCode(sales)) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer?.id]);

  if (!booking) return null;
  const clear = (k) => errors[k] && setErrors(({ [k]: _, ...rest }) => rest);
  const setDetail = (k) => (v) => { setDetails((d) => ({ ...d, [k]: v })); clear(k); };

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (!invoiceNo.trim()) found.invoice = "Enter the invoice number.";
    if (!retailDate) found.date = "Choose the retail date.";
    if (method === "finance" && !financierId) found.financier = "Choose the financier.";
    Object.assign(found, validateDetails(details, { mobile: booking.customerMobile ?? customer?.mobile }));
    setErrors(found);
    const first = ORDER.find((k) => found[k]);
    if (first) {
      document.getElementById(`retail-${first}`)?.focus();
      return;
    }
    try {
      const id = await change.mutateAsync((d) =>
        d.retails.record(booking.id, {
          invoiceNo: invoiceNo.trim(),
          retailDate: toISODate(retailDate),
          paymentMethod: method,
          financierId: method === "finance" ? financierId : null,
          details: toDetails(details),
        })
      );
      toast.success(`Retailed. ${booking.chassisNo} is sold, and its service schedule is set.`);
      onOpenChange(false);
      onRetailed?.(id);
    } catch (err) {
      if (err.code === "23505") setErrors({ invoice: err.message });
      else toast.error(err.message);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
        <DialogContent size="lg">
          <form onSubmit={submit} noValidate className="contents">
            <DialogHeader>
              <DialogTitle>Retail</DialogTitle>
              <DialogDescription>
                {booking.customerName} · {booking.modelName} {booking.variantName}, {booking.colour} · <span className="font-mono">{booking.chassisNo}</span>
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-6">
              <section aria-labelledby="retail-sale-heading" className="flex flex-col gap-4">
                <Heading level={3} id="retail-sale-heading">Sale</Heading>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Invoice no." required error={errors.invoice} id="retail-invoice">
                    <Input value={invoiceNo} onChange={(e) => { setInvoiceNo(e.target.value); clear("invoice"); }} maxLength={40} className="uppercase" autoComplete="off" autoFocus />
                  </FormField>
                  <FormField label="Retail date" required error={errors.date} id="retail-date">
                    <DatePicker value={retailDate} onChange={(d) => { setRetailDate(d); clear("date"); }} maxDate={new Date()} clearable={false} />
                  </FormField>
                </div>
                <FieldGroup legend="How did the customer pay?" required>
                  <RadioGroup value={method} onValueChange={(m) => { setMethod(m); clear("financier"); }} className="flex-row flex-wrap gap-x-6">
                    <RadioOption value="cash" label="Cash" description="Paid in full, by any means" />
                    <RadioOption value="finance" label="Finance" description="Through a financier" />
                  </RadioGroup>
                </FieldGroup>
                {method === "finance" && (
                  <div className="flex flex-col gap-1.5">
                    <FormField label="Financier" required error={errors.financier} id="retail-financier">
                      <FinancierPicker value={financierId} onChange={(v) => { setFinancierId(v); clear("financier"); }} />
                    </FormField>
                    {profile.role === "admin" ? (
                      <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setAddingFinancier(true)}>
                        <Plus aria-hidden="true" />
                        Add financier
                      </Button>
                    ) : (
                      <Text variant="small" tone="muted">Not on the list? Ask your admin to add it in Financiers.</Text>
                    )}
                  </div>
                )}
              </section>
              <SaleDetailsSections values={details} set={setDetail} errors={errors} idPrefix="retail-" />
              <Text variant="small" tone="muted">No amounts are recorded. After the retail, add insurance and then registration under Paperwork.</Text>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={change.isPending}>Cancel</Button>
              </DialogClose>
              <Button type="submit" loading={change.isPending}>Record retail</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <PartnerDialog
        open={addingFinancier}
        onOpenChange={setAddingFinancier}
        config={FINANCIER_CONFIG}
        partner={null}
        onSaved={(f) => { setFinancierId(f.id); clear("financier"); }}
      />
    </>
  );
}
