import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, MobileInput } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";
import { Heading } from "@/components/ui/typography";
import { useSalesChange } from "@/features/enquiries/queries";
import { CustomerDetailsFields, detailsFrom, validateDetails, toDetails } from "@/features/retail/DetailsFields";

const initial = (c) => ({ ...detailsFrom(c, null), name: c?.name ?? "", mobile: c?.mobile ?? "", notes: c?.notes ?? "" });

/**
 * Correct a customer's name, mobile, address, notes and the details taken at retail. Owner or admin.
 * The retail details are optional here (they are required only when recording a retail), but must be valid.
 */
export function EditCustomerDialog({ open, onOpenChange, customer }) {
  const change = useSalesChange();
  const [values, setValues] = React.useState(() => initial(customer));
  const [errors, setErrors] = React.useState({});

  React.useEffect(() => {
    if (open) {
      setValues(initial(customer));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer?.id]);

  const setValue = (f) => (value) => {
    setValues((v) => ({ ...v, [f]: value }));
    if (errors[f]) setErrors(({ [f]: _, ...rest }) => rest);
  };
  const set = (f) => (e) => setValue(f)(e.target.value);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (values.name.trim().length < 2) found.name = "Enter the customer's name.";
    if (!/^[6-9][0-9]{9}$/.test(values.mobile)) found.mobile = "Enter a 10-digit mobile number.";
    Object.assign(found, validateDetails(values, { mobile: values.mobile, required: false, nominee: false }));
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`customer-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    try {
      const { pincode, guardianRelation, guardianName, dob, aadhaar, pan, altMobile } = toDetails(values);
      await change.mutateAsync((d) =>
        d.customers.update(customer.id, customer.version, {
          name: values.name.trim(), mobile: values.mobile, address: values.address.trim(), notes: values.notes.trim(),
          pincode, guardianRelation, guardianName, dob, aadhaar, pan, altMobile,
        })
      );
      toast.success("Customer details saved");
      onOpenChange(false);
    } catch (err) {
      if (err.code === "duplicate") setErrors({ mobile: err.message });
      else toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>Edit customer</DialogTitle>
            <DialogDescription>Changes show on all of this customer's enquiries and sales. Details for retail are optional here; they're required when recording a retail.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormField label="Name" required error={errors.name} id="customer-name">
              <Input value={values.name} onChange={set("name")} maxLength={120} autoComplete="off" />
            </FormField>
            <FormField label="Mobile" required error={errors.mobile} id="customer-mobile">
              <MobileInput value={values.mobile} onChange={set("mobile")} />
            </FormField>
            <FormField label="Address" optional error={errors.address} id="customer-address">
              <Textarea value={values.address} onChange={set("address")} rows={2} maxLength={300} />
            </FormField>
            <section aria-labelledby="customer-retail-heading" className="flex flex-col gap-3">
              <Heading level={3} id="customer-retail-heading">Details for retail</Heading>
              <CustomerDetailsFields values={values} set={setValue} errors={errors} idPrefix="customer-" required={false} showAddress={false} />
            </section>
            <FormField label="Notes" optional id="customer-notes">
              <Textarea value={values.notes} onChange={set("notes")} rows={3} maxLength={1000} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={change.isPending}>Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
