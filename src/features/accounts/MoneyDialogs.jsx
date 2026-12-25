import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, MoneyInput } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SimpleSelect } from "@/components/ui/select";
import { FormField, FieldGroup } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { METHODS, amountsFrom, validateAmounts, toAmounts } from "@/domain/money";
import { toISODate } from "@/lib/dates";
import { formatINR } from "@/lib/utils";
import { useLastDefined } from "@/lib/use-last-defined";
import { PriceFields } from "./PriceFields";
import { useManualNumbers, useMoneyChange } from "./queries";

const METHOD_OPTIONS = Object.entries(METHODS).map(([value, label]) => ({ value, label }));

/** One money form: values, validation, save. The form mounts afresh each time it opens. */
function MoneyForm({ onClose, title, description, submitLabel, destructive, initial, validate, save, done, size = "sm", children }) {
  const change = useMoneyChange();
  const [values, setValues] = React.useState(initial);
  const [errors, setErrors] = React.useState({});
  const set = (f) => (v) => {
    setValues((s) => ({ ...s, [f]: v }));
    if (errors[f]) setErrors(({ [f]: _, ...rest }) => rest);
  };
  async function submit(e) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`money-${first}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) => save(d, values));
      toast.success(typeof done === "function" ? done(values) : done);
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  }
  return (
    <DialogContent size={size}>
      <form onSubmit={submit} noValidate className="contents">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">{children({ values, set, setValues, errors })}</DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={change.isPending}>Go back</Button>
          </DialogClose>
          <Button type="submit" variant={destructive ? "destructive" : "default"} loading={change.isPending}>{submitLabel}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/** Who the money is from or for: asked only when both the customer and the financier are possible. */
function PartyField({ legend, parties, value, onChange, balance, field }) {
  if (parties.length < 2) return null;
  return (
    <FieldGroup legend={legend} required>
      <RadioGroup value={value} onValueChange={onChange} className="flex-row flex-wrap gap-x-6">
        <RadioOption value="customer" label="Customer" description={formatINR(balance[`customer${field}`])} />
        <RadioOption value="financier" label={balance.financierName || "Financier"} description={formatINR(balance[`financier${field}`])} />
      </RadioGroup>
    </FieldGroup>
  );
}

function MethodAndDate({ values, set, errors }) {
  return (
    <>
      <FormField label="Paid by" required error={errors.method} id="money-method">
        <SimpleSelect value={values.method} onValueChange={set("method")} options={METHOD_OPTIONS} placeholder="Choose how" />
      </FormField>
      <FormField label="Date" required error={errors.date} id="money-date">
        <DatePicker value={values.date} onChange={set("date")} maxDate={new Date()} clearable={false} />
      </FormField>
    </>
  );
}

const partiesWith = (b, field) => ["customer", "financier"].filter((p) => b[`${p}${field}`] > 0);

function PaymentForm({ balance: b, onClose }) {
  const advance = !b.retailId;
  const parties = advance ? ["customer"] : partiesWith(b, "Due");
  const first = parties[0] ?? "customer";
  const due = (party) => b[`${party}Due`];
  const { data: manual = false } = useManualNumbers();
  return (
    <MoneyForm
      onClose={onClose}
      title={advance ? "Add booking advance" : "Add payment"}
      description={advance ? `${b.customerName} · it carries over to the sale.` : `${b.customerName} · invoice ${b.invoiceNo}`}
      submitLabel={advance ? "Save advance" : "Save payment"}
      initial={{ party: first, amount: advance ? "" : String(due(first)), method: "", date: new Date(), note: "", receiptNo: "" }}
      validate={(v) => ({
        ...(manual && !Number(v.receiptNo) && { receiptNo: "Enter the number on the paper receipt." }),
        ...(!Number(v.amount) ? { amount: "Enter the amount." } : !advance && Number(v.amount) > due(v.party) && { amount: `Only ${formatINR(due(v.party))} is due.` }),
        ...(!v.method && { method: "Choose how it was paid." }),
        ...(!v.date && { date: "Choose the date." }),
      })}
      save={(d, v) => d.payments.record(b.bookingId, { party: v.party, amount: Number(v.amount), method: v.method, paidOn: toISODate(v.date), note: v.note.trim() || null, receiptNo: manual ? Number(v.receiptNo) : null })}
      done={(v) => `${formatINR(v.amount)} received`}
    >
      {({ values, set, setValues, errors }) => (
        <>
          {manual && (
            <FormField label="Receipt no." required error={errors.receiptNo} hint="The number printed on the paper receipt" id="money-receiptNo">
              <Input value={values.receiptNo} onChange={(e) => set("receiptNo")(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={8} autoComplete="off" autoFocus />
            </FormField>
          )}
          <PartyField legend="From" field="Due" parties={parties} balance={b} value={values.party} onChange={(p) => setValues((s) => ({ ...s, party: p, amount: String(due(p)) }))} />
          <FormField label="Amount" required error={errors.amount} hint={advance ? undefined : `${formatINR(due(values.party))} is due`} id="money-amount">
            <MoneyInput value={values.amount} onChange={set("amount")} autoFocus={!manual} />
          </FormField>
          <MethodAndDate values={values} set={set} errors={errors} />
          <FormField label="Note" optional id="money-note">
            <Input value={values.note} onChange={(e) => set("note")(e.target.value)} maxLength={300} placeholder="For example: UPI or cheque number" />
          </FormField>
        </>
      )}
    </MoneyForm>
  );
}

function RefundForm({ balance: b, onClose }) {
  const parties = partiesWith(b, "Refund");
  const first = parties[0] ?? "customer";
  const pending = (party) => b[`${party}Refund`];
  return (
    <MoneyForm
      onClose={onClose}
      title="Record refund"
      description={`${b.customerName}. Record it once the money is paid back.`}
      submitLabel="Save refund"
      initial={{ party: first, amount: String(pending(first)), kept: "", reason: "", method: "", date: new Date() }}
      validate={(v) => {
        const amount = Number(v.amount);
        const kept = Number(v.kept);
        return {
          ...(!amount && !kept
            ? { amount: "Enter the amount paid back." }
            : amount + kept > pending(v.party) && { amount: `Only ${formatINR(pending(v.party))} is to be paid back${kept ? ", with the amount kept" : ""}.` }),
          ...(kept > 0 && !v.reason.trim() && { reason: "Give a reason for keeping it." }),
          ...(amount > 0 && !v.method && { method: "Choose how it was paid." }),
          ...(!v.date && { date: "Choose the date." }),
        };
      }}
      save={(d, v) =>
        d.payments.refund(b.bookingId, {
          party: v.party, amount: Number(v.amount), method: v.method || null, paidOn: toISODate(v.date),
          keptAmount: Number(v.kept), keptReason: v.reason.trim() || null,
        })
      }
      done="Refund saved"
    >
      {({ values, set, setValues, errors }) => (
        <>
          <PartyField
            legend="Paid back to" field="Refund" parties={parties} balance={b} value={values.party}
            onChange={(p) => setValues((s) => ({ ...s, party: p, amount: String(pending(p)), kept: "", reason: "" }))}
          />
          {b.closed && (
            <FormField label="Amount kept" optional hint="If the dealership keeps part of the money" id="money-kept">
              <MoneyInput
                value={values.kept}
                onChange={(k) => setValues((s) => ({ ...s, kept: k, amount: String(Math.max(pending(s.party) - Number(k), 0)) }))}
              />
            </FormField>
          )}
          {Number(values.kept) > 0 && (
            <FormField label="Reason for keeping it" required error={errors.reason} id="money-reason">
              <Input value={values.reason} onChange={(e) => set("reason")(e.target.value)} maxLength={300} placeholder="For example: cancellation charge" />
            </FormField>
          )}
          <FormField label="Amount paid back" required error={errors.amount} hint={`${formatINR(pending(values.party))} to settle`} id="money-amount">
            <MoneyInput value={values.amount} onChange={set("amount")} />
          </FormField>
          <MethodAndDate values={values} set={set} errors={errors} />
        </>
      )}
    </MoneyForm>
  );
}

export const paymentName = (p) => (p.kind === "receipt" ? `Receipt ${p.number}` : p.kind === "refund" ? `Refund ${p.number}` : "Amount kept");

function CancelForm({ payment: p, onClose }) {
  return (
    <MoneyForm
      onClose={onClose}
      destructive
      title={`Cancel ${paymentName(p).toLowerCase()}?`}
      description={`${formatINR(p.amount)}. It stays on the list, marked Cancelled. This can't be undone.`}
      submitLabel={p.kind === "receipt" ? "Cancel receipt" : p.kind === "refund" ? "Cancel refund" : "Cancel amount kept"}
      initial={{ reason: "" }}
      validate={(v) => (v.reason.trim() ? {} : { reason: "Give a reason. It is kept in the activity log." })}
      save={(d, v) => d.payments.cancel(p.id, v.reason.trim())}
      done={`${paymentName(p)} cancelled`}
    >
      {({ values, set, errors }) => (
        <FormField label="Reason" required error={errors.reason} hint="For example: typed the wrong amount." id="money-reason">
          <Textarea value={values.reason} onChange={(e) => set("reason")(e.target.value)} maxLength={300} autoFocus />
        </FormField>
      )}
    </MoneyForm>
  );
}

function AmountsForm({ sale, onClose }) {
  const adding = sale.onRoadPrice == null;
  return (
    <MoneyForm
      onClose={onClose}
      size="lg"
      title={adding ? "Add sale amounts" : "Change sale amounts"}
      description={`${sale.customerName} · invoice ${sale.invoiceNo}`}
      submitLabel="Save amounts"
      initial={{ ...amountsFrom(sale), reason: "" }}
      validate={(v) => ({
        ...validateAmounts(v, sale.paymentMethod),
        ...(!adding && !v.reason.trim() && { reason: "Give a reason. It is kept in the activity log." }),
      })}
      save={(d, v) => d.retails.saveAmounts(sale.id, toAmounts(v, sale.paymentMethod), v.reason.trim() || null)}
      done="Sale amounts saved"
    >
      {({ values, set, errors }) => (
        <>
          <PriceFields values={values} set={set} errors={errors} method={sale.paymentMethod} idPrefix="money-" />
          {!adding && (
            <>
              <FormField label="Reason for the change" required error={errors.reason} id="money-reason">
                <Textarea value={values.reason} onChange={(e) => set("reason")(e.target.value)} maxLength={300} />
              </FormField>
              <Text variant="small" tone="muted">If more was already paid than the new price, the extra shows under Refund pending.</Text>
            </>
          )}
        </>
      )}
    </MoneyForm>
  );
}

/**
 * The money forms of a booking or sale. action: null, or
 * { type: "payment" | "refund", balance } | { type: "cancel", payment } | { type: "amounts", sale }
 */
export function MoneyDialogs({ action, onClose }) {
  const shown = useLastDefined(action ?? undefined);
  // a new key for every opening, so a form never starts with what was typed last time
  const opened = React.useRef({ action: null, key: 0 });
  if (action && action !== opened.current.action) opened.current = { action, key: opened.current.key + 1 };
  const key = opened.current.key;
  return (
    <Dialog open={Boolean(action)} onOpenChange={(o) => !o && onClose()}>
      {shown?.type === "payment" && <PaymentForm key={key} balance={shown.balance} onClose={onClose} />}
      {shown?.type === "refund" && <RefundForm key={key} balance={shown.balance} onClose={onClose} />}
      {shown?.type === "cancel" && <CancelForm key={key} payment={shown.payment} onClose={onClose} />}
      {shown?.type === "amounts" && <AmountsForm key={key} sale={shown.sale} onClose={onClose} />}
    </Dialog>
  );
}
