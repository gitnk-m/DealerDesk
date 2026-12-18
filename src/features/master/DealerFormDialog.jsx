import * as React from "react";
import { CalendarPlus } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { CheckboxField } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/toaster";
import { DEFAULT_EXECUTIVE_LIMIT } from "@/domain/constants";
import { toISODate, fromISODate, plusOneYear } from "@/lib/dates";
import { useSaveDealer } from "./queries";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function initialValues(dealer) {
  if (dealer) {
    return {
      name: dealer.name ?? "",
      city: dealer.city ?? "",
      phone: dealer.phone ?? "",
      email: dealer.email ?? "",
      isTrial: dealer.isTrial,
      start: fromISODate(dealer.subscriptionStart),
      end: fromISODate(dealer.subscriptionEnd),
      executiveLimit: String(dealer.executiveLimit),
      serviceReminderDays: String(dealer.serviceReminderDays),
      notes: dealer.notes ?? "",
    };
  }
  const today = new Date();
  return {
    name: "", city: "", phone: "", email: "", isTrial: false,
    start: today, end: plusOneYear(today),
    executiveLimit: String(DEFAULT_EXECUTIVE_LIMIT), serviceReminderDays: "7", notes: "",
  };
}

function validate(v) {
  const e = {};
  if (v.name.trim().length < 2) e.name = "Enter the dealership's name.";
  if (v.email.trim() && !EMAIL.test(v.email.trim())) e.email = "Enter a valid email, like owner@example.com.";
  if (!v.start) e.start = "Choose the start date.";
  if (!v.end) e.end = "Choose the end date.";
  else if (v.start && v.end < v.start) e.end = "The end date can't be before the start date.";
  const limit = Number(v.executiveLimit);
  if (!Number.isInteger(limit) || limit < 0 || limit > 100) e.executiveLimit = "Enter a whole number from 0 to 100.";
  const days = Number(v.serviceReminderDays);
  if (!Number.isInteger(days) || days < 0 || days > 60) e.serviceReminderDays = "Enter a whole number from 0 to 60.";
  return e;
}

/** Add a dealer (dealer = null) or edit one. Suspend and resume live on the dealer page, not here. */
export function DealerFormDialog({ open, onOpenChange, dealer, onSaved }) {
  const [values, setValues] = React.useState(() => initialValues(dealer));
  const [errors, setErrors] = React.useState({});
  const save = useSaveDealer();
  const isNew = !dealer;

  React.useEffect(() => {
    if (open) {
      setValues(initialValues(dealer));
      setErrors({});
    }
  }, [open, dealer]);

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };
  const onText = (field) => (e) => set(field)(e.target.value);

  const addYear = () => set("end")(plusOneYear(values.end ?? values.start ?? new Date()));

  async function submit(e) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`dealer-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    const payload = {
      name: values.name.trim(),
      city: values.city.trim() || null,
      phone: values.phone.trim() || null,
      email: values.email.trim() || null,
      isTrial: values.isTrial,
      subscriptionStart: toISODate(values.start),
      subscriptionEnd: toISODate(values.end),
      executiveLimit: Number(values.executiveLimit),
      serviceReminderDays: Number(values.serviceReminderDays),
      notes: values.notes.trim() || null,
    };
    try {
      const saved = await save.mutateAsync({ id: dealer?.id, version: dealer?.version, values: payload });
      toast.success(isNew ? `${saved.name} added` : `${saved.name} saved`);
      onOpenChange(false);
      onSaved?.(saved);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={save.isPending ? undefined : onOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{isNew ? "Add dealer" : `Edit ${dealer.name}`}</DialogTitle>
            <DialogDescription>
              {isNew ? "After saving, open the dealer to add their admin." : "Changes to the subscription are recorded in the dealer's activity log."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="Dealership name" required error={errors.name} id="dealer-name" className="sm:col-span-2">
              <Input value={values.name} onChange={onText("name")} placeholder="e.g. GN Ragav Motors" maxLength={120} autoComplete="organization" />
            </FormField>
            <FormField label="City" optional id="dealer-city">
              <Input value={values.city} onChange={onText("city")} placeholder="e.g. Arani" />
            </FormField>
            <FormField label="Phone" optional id="dealer-phone">
              <Input type="tel" inputMode="tel" value={values.phone} onChange={onText("phone")} placeholder="e.g. 04173 222333" />
            </FormField>
            <FormField label="Email" optional error={errors.email} id="dealer-email" className="sm:col-span-2">
              <Input type="email" value={values.email} onChange={onText("email")} placeholder="owner@example.com" />
            </FormField>

            <div className="sm:col-span-2 border-t pt-4">
              <p className="text-sm font-semibold">Subscription</p>
            </div>
            <FormField label="Start date" required error={errors.start} id="dealer-start">
              <DatePicker value={values.start} onChange={set("start")} clearable={false} />
            </FormField>
            <div className="flex flex-col gap-1.5">
              <FormField label="End date" required error={errors.end} id="dealer-end">
                <DatePicker value={values.end} onChange={set("end")} minDate={values.start ?? undefined} clearable={false} />
              </FormField>
              <Button type="button" variant="ghost" size="sm" className="self-start" onClick={addYear}>
                <CalendarPlus aria-hidden="true" />
                Add 1 year
              </Button>
            </div>
            <CheckboxField
              className="sm:col-span-2"
              label="Trial"
              description="Shown as Trial until the last 30 days."
              checked={values.isTrial}
              onCheckedChange={(c) => set("isTrial")(c === true)}
            />
            <FormField label="Executive limit" required error={errors.executiveLimit} hint="Active executives allowed" id="dealer-executiveLimit">
              <Input type="number" inputMode="numeric" min={0} max={100} value={values.executiveLimit} onChange={onText("executiveLimit")} />
            </FormField>
            <FormField label="Service reminder" required error={errors.serviceReminderDays} hint="Days before a service is due" id="dealer-serviceReminderDays">
              <Input type="number" inputMode="numeric" min={0} max={60} value={values.serviceReminderDays} onChange={onText("serviceReminderDays")} />
            </FormField>
            <FormField label="Notes" optional id="dealer-notes" className="sm:col-span-2">
              <Textarea value={values.notes} onChange={onText("notes")} placeholder="Anything DealerDesk staff should know" />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={save.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={save.isPending}>{isNew ? "Add dealer" : "Save changes"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
