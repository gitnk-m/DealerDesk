import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormField, FieldGroup } from "@/components/ui/form-field";
import { Combobox } from "@/components/ui/combobox";
import { SimpleSelect } from "@/components/ui/select";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { toast } from "@/components/ui/toaster";
import { STATUS_LABELS } from "@/domain/statuses";
import { useVehicles } from "@/features/stock/queries";
import { ColourPicker } from "@/features/stock/ColourPicker";
import { HandledByField } from "@/features/staff/HandledByField";
import { useModelOptions, useSalesChange } from "./queries";

const ANY = "__any__";
const SOURCES = Object.entries(STATUS_LABELS.source).map(([value, label]) => ({ value, label }));

/** Change what an open enquiry is about: model, variant, colour, source and who handles it. */
export function EditEnquiryDialog({ open, onOpenChange, enquiry }) {
  const change = useSalesChange();
  const { options: models } = useModelOptions();
  const { data: vehicles = [] } = useVehicles();
  const [values, setValues] = React.useState({ modelId: "", variantId: ANY, colour: "", source: "walk_in", staffNameId: null });
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (open && enquiry) {
      setValues({ modelId: enquiry.modelId, variantId: enquiry.variantId ?? ANY, colour: enquiry.colour ?? "", source: enquiry.source, staffNameId: enquiry.staffNameId });
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, enquiry?.id]);

  const model = models.find((m) => m.value === values.modelId);
  const colours = React.useMemo(() => {
    const forModel = new Set(vehicles.filter((v) => v.modelId === values.modelId).map((v) => v.colour));
    const all = new Set(vehicles.map((v) => v.colour));
    return [...[...forModel].sort(), ...[...all].filter((c) => !forModel.has(c)).sort()];
  }, [vehicles, values.modelId]);
  if (!enquiry) return null;

  const set = (f) => (v) => setValues((s) => ({ ...s, [f]: v, ...(f === "modelId" && v !== s.modelId ? { variantId: ANY } : {}) }));

  async function submit(e) {
    e.preventDefault();
    if (!values.modelId) {
      setError("Choose the model the customer is interested in.");
      document.getElementById("edit-enquiry-model")?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) =>
        d.enquiries.update(enquiry.id, enquiry.version, {
          modelId: values.modelId,
          variantId: values.variantId === ANY ? null : values.variantId,
          colour: values.colour.trim() || null,
          source: values.source,
          staffNameId: values.staffNameId,
        })
      );
      toast.success("Enquiry updated");
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>Edit enquiry</DialogTitle>
            <DialogDescription>What {enquiry.customerName} is interested in.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormField label="Model" required error={error} id="edit-enquiry-model">
              <Combobox value={values.modelId} onChange={(v) => { set("modelId")(v); setError(""); }} options={models} placeholder="Choose a model" searchPlaceholder="Type a model…" />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Variant" optional id="edit-enquiry-variant">
                <SimpleSelect value={values.variantId} onValueChange={set("variantId")} options={[{ value: ANY, label: "Not decided yet" }, ...(model?.variants ?? [])]} />
              </FormField>
              <FormField label="Colour" optional id="edit-enquiry-colour">
                <ColourPicker value={values.colour} onChange={set("colour")} suggestions={colours} placeholder="Not decided yet" />
              </FormField>
            </div>
            <FieldGroup legend="How did they come to you?" required>
              <RadioGroup value={values.source} onValueChange={set("source")} className="flex-row flex-wrap gap-x-5">
                {SOURCES.map((s) => <RadioOption key={s.value} value={s.value} label={s.label} />)}
              </RadioGroup>
            </FieldGroup>
            <HandledByField value={values.staffNameId} onChange={set("staffNameId")} current={{ id: enquiry.staffNameId, name: enquiry.staffName }} id="edit-enquiry-staff" />
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button></DialogClose>
            <Button type="submit" loading={change.isPending}>Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
