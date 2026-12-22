import * as React from "react";
import { CheckCircle2, UserRound } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, MobileInput } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, FieldGroup } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { Combobox } from "@/components/ui/combobox";
import { SimpleSelect } from "@/components/ui/select";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { data } from "@/data";
import { toISODate, fromISODate } from "@/lib/dates";
import { STATUS_LABELS } from "@/domain/statuses";
import { useVehicles } from "@/features/stock/queries";
import { ColourPicker } from "@/features/stock/ColourPicker";
import { useCustomers, useModelOptions, useSalesChange, inDaysISO } from "./queries";
import { formatMobile } from "@/lib/utils";

const ANY = "__any__";
const SOURCES = Object.entries(STATUS_LABELS.source).map(([value, label]) => ({ value, label }));
const blank = () => ({
  mobile: "", name: "", address: "", notes: "",
  modelId: "", variantId: ANY, colour: "", source: "walk_in", nextFollowUpOn: fromISODate(inDaysISO(1)),
});

/**
 * New enquiry. Starts with the mobile number: a new customer is added, one of your own is reused,
 * and another executive's customer is refused without showing any details.
 * `customer` (optional) skips the mobile step: a new enquiry for that customer.
 * onCreated(enquiryId) after saving.
 */
export function NewEnquiryDialog({ open, onOpenChange, customer: presetCustomer, onCreated }) {
  const change = useSalesChange();
  const { data: customers = [] } = useCustomers();
  const { data: vehicles = [] } = useVehicles();
  const { options: models, isLoading: modelsLoading } = useModelOptions();
  const [values, setValues] = React.useState(blank);
  const [errors, setErrors] = React.useState({});
  const [check, setCheck] = React.useState({ state: "idle" }); // idle | checking | new | found | other | failed

  React.useEffect(() => {
    if (open) {
      setValues(blank());
      setErrors({});
      setCheck(presetCustomer ? { state: "found", customerId: presetCustomer.id } : { state: "idle" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetCustomer?.id]);

  // Check the number as soon as it has 10 digits.
  React.useEffect(() => {
    if (!open || presetCustomer) return undefined;
    if (values.mobile.length !== 10) {
      setCheck({ state: "idle" });
      return undefined;
    }
    let alive = true;
    setCheck({ state: "checking" });
    data.enquiries
      .checkMobile(values.mobile)
      .then((r) => {
        if (!alive) return;
        if (r.status === "found") setCheck({ state: "found", customerId: r.customerId });
        else if (r.status === "other_executive") setCheck({ state: "other" });
        else setCheck({ state: "new" });
      })
      .catch((err) => alive && setCheck({ state: "failed", message: err.message }));
    return () => {
      alive = false;
    };
  }, [open, presetCustomer, values.mobile]);

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value, ...(field === "modelId" ? { variantId: ANY } : {}) }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };

  const found = presetCustomer ?? (check.state === "found" ? customers.find((c) => c.id === check.customerId) : null);
  const model = models.find((m) => m.value === values.modelId);
  const colourOptions = React.useMemo(() => {
    const forModel = new Set(vehicles.filter((v) => v.modelId === values.modelId).map((v) => v.colour));
    const all = new Set(vehicles.map((v) => v.colour));
    return [...[...forModel].sort(), ...[...all].filter((c) => !forModel.has(c)).sort()];
  }, [vehicles, values.modelId]);

  const isNew = !presetCustomer && check.state === "new";
  const ready = Boolean(presetCustomer) || check.state === "new" || check.state === "found";

  function validate() {
    const e = {};
    if (!presetCustomer) {
      if (!/^[6-9][0-9]{9}$/.test(values.mobile)) e.mobile = "Enter the customer's 10-digit mobile number.";
      else if (check.state === "other") e.mobile = "This customer is handled by another executive. Ask your Admin.";
      else if (!ready) e.mobile = "Wait for the number to be checked.";
    }
    if (isNew && values.name.trim().length < 2) e.name = "Enter the customer's name.";
    if (!values.modelId) e.modelId = "Choose the model the customer is interested in.";
    if (!values.nextFollowUpOn) e.nextFollowUpOn = "Pick the date of the first follow-up.";
    return e;
  }

  async function submit(ev) {
    ev.preventDefault();
    const found_ = validate();
    setErrors(found_);
    if (Object.keys(found_).length) {
      document.getElementById(`new-enquiry-${Object.keys(found_)[0]}`)?.focus();
      return;
    }
    try {
      const id = await change.mutateAsync((d) =>
        d.enquiries.create({
          customerId: isNew ? null : found?.id ?? check.customerId,
          customer: isNew ? { name: values.name.trim(), mobile: values.mobile, address: values.address.trim(), notes: values.notes.trim() } : null,
          modelId: values.modelId,
          variantId: values.variantId === ANY ? null : values.variantId,
          colour: values.colour.trim() || null,
          source: values.source,
          nextFollowUpOn: toISODate(values.nextFollowUpOn),
        })
      );
      toast.success(isNew ? `${values.name.trim()} added with a new enquiry` : "Enquiry added");
      onOpenChange(false);
      onCreated?.(id);
    } catch (err) {
      if (err.code === "23505") {
        setCheck({ state: "other" });
        setErrors({ mobile: err.message });
      } else toast.error(err.message);
    }
  }

  const id = (f) => `new-enquiry-${f}`;
  const mobileHint =
    check.state === "checking" ? undefined : check.state === "new" ? "New customer: fill in their details below." : "10 digits. We check if the customer is already with you.";

  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>New enquiry</DialogTitle>
            <DialogDescription>
              {presetCustomer ? `Another enquiry for ${presetCustomer.name}.` : "Start with the customer's mobile number."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            {!presetCustomer && (
              <div className="flex flex-col gap-2">
                <FormField label="Mobile" required hint={mobileHint} error={errors.mobile} id={id("mobile")}>
                  <MobileInput value={values.mobile} onChange={(e) => set("mobile")(e.target.value)} autoFocus />
                </FormField>
                <div aria-live="polite">
                  {check.state === "checking" && (
                    <Text variant="small" tone="muted" className="flex items-center gap-2"><Spinner className="size-4" /> Checking the number…</Text>
                  )}
                  {check.state === "other" && !errors.mobile && (
                    <Text variant="small" tone="danger">This customer is handled by another executive. Ask your Admin.</Text>
                  )}
                  {check.state === "failed" && <Text variant="small" tone="danger">{check.message}</Text>}
                </div>
              </div>
            )}

            {found && (
              <div className="flex items-center gap-3 rounded-md border bg-muted/50 px-3 py-2.5">
                <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-success-foreground" />
                <div className="min-w-0">
                  <Text variant="label">{presetCustomer ? found.name : `Already your customer: ${found.name}`}</Text>
                  <Text variant="small" tone="muted">{formatMobile(found.mobile)}{found.address ? ` · ${found.address}` : ""}</Text>
                </div>
              </div>
            )}

            {isNew && (
              <fieldset className="flex flex-col gap-4">
                <legend className="mb-3 flex items-center gap-2 text-sm font-semibold"><UserRound aria-hidden="true" className="size-4" /> Customer</legend>
                <FormField label="Name" required error={errors.name} id={id("name")}>
                  <Input value={values.name} onChange={(e) => set("name")(e.target.value)} maxLength={120} autoComplete="off" />
                </FormField>
                <FormField label="Address" optional id={id("address")}>
                  <Textarea value={values.address} onChange={(e) => set("address")(e.target.value)} rows={2} maxLength={300} />
                </FormField>
                <FormField label="Notes" optional hint="Anything useful: who referred them, best time to call." id={id("notes")}>
                  <Textarea value={values.notes} onChange={(e) => set("notes")(e.target.value)} rows={2} maxLength={1000} />
                </FormField>
              </fieldset>
            )}

            <fieldset className="flex flex-col gap-4" disabled={!ready}>
              <legend className="mb-3 text-sm font-semibold">Enquiry</legend>
              {!ready && <Text variant="small" tone="muted">Enter the mobile number first.</Text>}
              <FormField label="Model" required error={errors.modelId} id={id("modelId")}>
                <Combobox
                  value={values.modelId}
                  onChange={set("modelId")}
                  options={models}
                  disabled={!ready}
                  placeholder={modelsLoading ? "Loading…" : models.length ? "Choose a model" : "Add models in Catalogue first"}
                  searchPlaceholder="Type a model…"
                  emptyText="No match. Check the catalogue."
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Variant" optional id={id("variantId")}>
                  <SimpleSelect
                    value={values.variantId}
                    onValueChange={set("variantId")}
                    disabled={!ready || !model}
                    options={[{ value: ANY, label: "Not decided yet" }, ...(model?.variants ?? [])]}
                  />
                </FormField>
                <FormField label="Colour" optional id={id("colour")}>
                  <ColourPicker value={values.colour} onChange={set("colour")} suggestions={colourOptions} disabled={!ready} placeholder="Not decided yet" />
                </FormField>
              </div>
              <FieldGroup legend="How did they come to you?" required>
                <RadioGroup value={values.source} onValueChange={set("source")} className="flex-row flex-wrap gap-x-5" disabled={!ready}>
                  {SOURCES.map((s) => <RadioOption key={s.value} value={s.value} label={s.label} />)}
                </RadioGroup>
              </FieldGroup>
              <FormField label="First follow-up" required hint="When will you call or meet them next?" error={errors.nextFollowUpOn} id={id("nextFollowUpOn")}>
                <DatePicker value={values.nextFollowUpOn} onChange={set("nextFollowUpOn")} minDate={new Date()} disabled={!ready} clearable={false} />
              </FormField>
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={change.isPending}>
              Save enquiry
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
