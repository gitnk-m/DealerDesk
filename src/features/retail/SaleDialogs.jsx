import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { toISODate, fromISODate } from "@/lib/dates";
import { useRetailChange, cleanReg, REGISTRATION } from "./queries";
import { SaleDetailsSections, detailsFrom, validateDetails, toDetails, lastRtoCode } from "./DetailsFields";

/** One small form: fields, validation, save. `fields` render the inputs; validate returns { field: message }. */
function SaleForm({ open, onOpenChange, title, description, submitLabel, destructive, initial, validate, save, done, size = "sm", children }) {
  const change = useRetailChange();
  const [values, setValues] = React.useState(initial);
  const [errors, setErrors] = React.useState({});
  React.useEffect(() => {
    if (open) {
      setValues(initial);
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = (f) => (v) => {
    setValues((s) => ({ ...s, [f]: v }));
    if (errors[f]) setErrors(({ [f]: _, ...rest }) => rest);
  };
  async function submit(e) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`sale-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) => save(d, values));
      toast.success(done);
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  }
  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent size={size}>
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">{children({ values, set, errors })}</DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant={destructive ? "destructive" : "default"} loading={change.isPending}>{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function InsuranceDialog({ open, onOpenChange, sale }) {
  if (!sale) return null;
  return (
    <SaleForm
      open={open}
      onOpenChange={onOpenChange}
      title="Save insurance"
      description={`${sale.customerName} · ${sale.chassisNo}`}
      submitLabel="Save insurance"
      initial={{ insurer: "", policyNo: "", start: fromISODate(sale.retailDate) }}
      validate={(v) => ({
        ...(!v.insurer.trim() && { insurer: "Enter the insurance company." }),
        ...(!v.policyNo.trim() && { policyNo: "Enter the policy number." }),
        ...(!v.start && { start: "Enter the date the policy starts." }),
      })}
      save={(d, v) => d.retails.saveInsurance(sale.id, { insurer: v.insurer.trim(), policyNo: v.policyNo.trim(), insuranceStart: toISODate(v.start) })}
      done="Insurance saved. Registration is next."
    >
      {({ values, set, errors }) => (
        <>
          <FormField label="Insurance company" required error={errors.insurer} id="sale-insurer">
            <Input value={values.insurer} onChange={(e) => set("insurer")(e.target.value)} maxLength={80} autoFocus />
          </FormField>
          <FormField label="Policy no." required error={errors.policyNo} id="sale-policyNo">
            <Input value={values.policyNo} onChange={(e) => set("policyNo")(e.target.value)} maxLength={40} className="font-mono uppercase" autoComplete="off" />
          </FormField>
          <FormField label="Policy start date" required error={errors.start} id="sale-start">
            <DatePicker value={values.start} onChange={set("start")} clearable={false} />
          </FormField>
        </>
      )}
    </SaleForm>
  );
}

export function RegistrationDialog({ open, onOpenChange, sale }) {
  if (!sale) return null;
  return (
    <SaleForm
      open={open}
      onOpenChange={onOpenChange}
      title="Save registration"
      description={`${sale.customerName} · ${sale.chassisNo}`}
      submitLabel="Save registration"
      initial={{ reg: sale.rtoCode ?? "" }}
      validate={(v) => {
        const reg = cleanReg(v.reg);
        if (!REGISTRATION.test(reg)) return { reg: "Enter a valid registration number, like TN25AB1234." };
        if (sale.rtoCode && !reg.startsWith(sale.rtoCode)) return { reg: `The registration number must start with the RTO code ${sale.rtoCode}.` };
        return {};
      }}
      save={(d, v) => d.retails.saveRegistration(sale.id, cleanReg(v.reg))}
      done="Registration saved. Paperwork complete."
    >
      {({ values, set, errors }) => (
        <FormField
          label="Registration no."
          required
          hint={sale.rtoCode ? `Starts with the RTO code ${sale.rtoCode}. Spaces and hyphens are removed.` : "For example TN25AB1234. Spaces and hyphens are removed."}
          error={errors.reg}
          id="sale-reg"
        >
          <Input value={values.reg} onChange={(e) => set("reg")(e.target.value)} maxLength={16} className="font-mono uppercase" autoComplete="off" autoFocus />
        </FormField>
      )}
    </SaleForm>
  );
}

/** Add (sales recorded before details were taken) or correct the customer and nominee details. */
export function SaleDetailsDialog({ open, onOpenChange, sale, sales = [] }) {
  if (!sale) return null;
  const adding = !sale.nomineeName;
  return (
    <SaleForm
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={adding ? "Add sale details" : "Edit sale details"}
      description={`${sale.customerName} · ${sale.chassisNo}. Customer details are saved on the customer too.`}
      submitLabel="Save details"
      initial={detailsFrom(sale.customer, sale, lastRtoCode(sales))}
      validate={(v) => validateDetails(v, { mobile: sale.customerMobile })}
      save={(d, v) => d.retails.saveDetails(sale.id, toDetails(v))}
      done="Sale details saved"
    >
      {({ values, set, errors }) => <SaleDetailsSections values={values} set={set} errors={errors} idPrefix="sale-" />}
    </SaleForm>
  );
}

/** Admin only, rare: the customer gives the bike back. */
export function CustomerReturnDialog({ open, onOpenChange, sale }) {
  if (!sale) return null;
  const retailDate = fromISODate(sale.retailDate);
  return (
    <SaleForm
      open={open}
      onOpenChange={onOpenChange}
      title="Return from customer"
      description={`${sale.customerName} gives back ${sale.chassisNo}.`}
      submitLabel="Record return"
      destructive
      initial={{ date: new Date(), reason: "" }}
      validate={(v) => ({
        ...(!v.date && { date: "Choose the date the bike came back." }),
        ...(!v.reason.trim() && { reason: "Give a reason. It is kept in the activity log." }),
      })}
      save={(d, v) => d.retails.returnFromCustomer(sale.id, toISODate(v.date), v.reason.trim())}
      done="Return recorded. The bike is back in stock."
    >
      {({ values, set, errors }) => (
        <>
          <Text variant="small" className="rounded-md bg-muted px-3 py-2">
            The sale and booking are marked <strong>Returned</strong> and keep their details. Services not yet done are cancelled.
            The bike goes back into stock, marked <strong>Returned by customer</strong>.
            Money already paid goes to <strong>Refund pending</strong> in Accounts. This can't be undone.
          </Text>
          <FormField label="Returned on" required error={errors.date} id="sale-date">
            <DatePicker value={values.date} onChange={set("date")} minDate={retailDate ?? undefined} maxDate={new Date()} clearable={false} />
          </FormField>
          <FormField label="Reason" required error={errors.reason} id="sale-reason">
            <Textarea value={values.reason} onChange={(e) => set("reason")(e.target.value)} maxLength={300} />
          </FormField>
        </>
      )}
    </SaleForm>
  );
}
