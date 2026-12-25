import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, MobileInput } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CheckboxField } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";
import { useAuth } from "@/app/auth";
import { useSavePartner } from "./queries";

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const toGstin = (text) => text.toUpperCase().replace(/\s+/g, "");

const initial = (p) => ({
  name: p?.name ?? "",
  contactPerson: p?.contactPerson ?? "",
  mobile: p?.mobile ?? "",
  city: p?.city ?? "",
  gstin: p?.gstin ?? "",
  notes: p?.notes ?? "",
  suppliesParts: p?.suppliesParts ?? false,
});

/**
 * Add or edit a vendor or financier.
 * config: { kind, noun ("vendor"), Noun ("Vendor"), withGstin, namePlaceholder, about }
 * onSaved(partner) is called after a successful save (e.g. to select a vendor just added).
 */
export function PartnerDialog({ open, onOpenChange, config, partner, onSaved }) {
  const { dealer } = useAuth();
  const [values, setValues] = React.useState(() => initial(partner));
  const [errors, setErrors] = React.useState({});
  const save = useSavePartner(config.kind);
  const isNew = !partner;
  const idFor = (f) => `${config.noun}-${f}`;

  React.useEffect(() => {
    if (open) {
      setValues(initial(partner));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, partner?.id]);

  const set = (field) => (e) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (values.name.trim().length < 2) found.name = `Enter the ${config.noun}'s name.`;
    if (values.mobile && !/^[6-9][0-9]{9}$/.test(values.mobile)) found.mobile = "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.";
    if (config.withGstin && values.gstin.trim() && !GSTIN.test(toGstin(values.gstin)))
      found.gstin = "Enter the 15-character GSTIN, like 33AAACB1234C1Z5.";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(idFor(Object.keys(found)[0]))?.focus();
      return;
    }
    const payload = {
      name: values.name.trim(),
      contactPerson: values.contactPerson.trim() || null,
      mobile: values.mobile || null,
      city: values.city.trim() || null,
      notes: values.notes.trim() || null,
      ...(config.withParts ? { suppliesParts: values.suppliesParts } : {}),
      ...(config.withGstin ? { gstin: values.gstin.trim() ? toGstin(values.gstin) : null } : {}),
    };
    try {
      const saved = await save.mutateAsync(
        isNew
          ? { action: "create", dealerId: dealer.id, values: payload }
          : { action: "update", id: partner.id, version: partner.version, values: payload }
      );
      toast.success(isNew ? `${saved.name} added` : `${saved.name} saved`);
      onOpenChange(false);
      onSaved?.(saved);
    } catch (err) {
      if (err.code === "duplicate") {
        setErrors({ name: err.message });
        document.getElementById(idFor("name"))?.focus();
      } else {
        toast.error(err.message);
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={save.isPending ? undefined : onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{isNew ? `Add ${config.noun}` : `Edit ${partner.name}`}</DialogTitle>
            <DialogDescription>{config.about}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="Name" required error={errors.name} id={idFor("name")} className="sm:col-span-2">
              <Input value={values.name} onChange={set("name")} placeholder={config.namePlaceholder} maxLength={120} autoComplete="organization" />
            </FormField>
            <FormField label="Contact person" optional id={idFor("contactPerson")}>
              <Input value={values.contactPerson} onChange={set("contactPerson")} maxLength={120} autoComplete="off" />
            </FormField>
            <FormField label="Mobile" optional error={errors.mobile} id={idFor("mobile")}>
              <MobileInput value={values.mobile} onChange={set("mobile")} />
            </FormField>
            <FormField label="City" optional id={idFor("city")} className={config.withGstin ? "" : "sm:col-span-2"}>
              <Input value={values.city} onChange={set("city")} maxLength={80} />
            </FormField>
            {config.withGstin && (
              <FormField label="GSTIN" optional error={errors.gstin} hint="15 characters" id={idFor("gstin")}>
                <Input value={values.gstin} onChange={set("gstin")} maxLength={20} className="font-mono uppercase" autoComplete="off" />
              </FormField>
            )}
            {config.withParts && (
              <CheckboxField
                className="sm:col-span-2"
                label="Supplies spare parts"
                description="Shown first when parts are received"
                checked={values.suppliesParts}
                onCheckedChange={(on) => setValues((v) => ({ ...v, suppliesParts: on === true }))}
              />
            )}
            <FormField label="Notes" optional id={idFor("notes")} className="sm:col-span-2">
              <Textarea value={values.notes} onChange={set("notes")} maxLength={1000} rows={2} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={save.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={save.isPending}>{isNew ? `Add ${config.noun}` : "Save changes"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
