import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, MoneyInput } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/select";
import { CheckboxField } from "@/components/ui/checkbox";
import { FormField, FieldGroup } from "@/components/ui/form-field";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { useCan } from "@/app/use-can";
import { CATEGORIES, UNITS, validatePart, parseQty } from "@/domain/parts";
import { useCatalogue } from "@/features/catalogue/queries";
import { usePartChange } from "./queries";

const toOptions = (o) => Object.entries(o).map(([value, label]) => ({ value, label }));
const initial = (p) => ({
  partNo: p?.partNo ?? "",
  name: p?.name ?? "",
  category: p?.category ?? "",
  unit: p?.unit ?? "piece",
  price: p ? String(p.price) : "",
  opening: "",
  reorderLevel: p?.reorderLevel == null ? "" : String(p.reorderLevel),
  location: p?.location ?? "",
  allModels: !p?.modelIds?.length,
  modelIds: p?.modelIds ?? [],
});

/**
 * Add or edit a part. `part` null adds one. Only Backoffice and Admin can type the stock already on the shelf.
 * onSaved(id) is called after a part is added (e.g. to put it on the delivery being typed).
 */
export function PartDialog({ open, onOpenChange, part, onSaved }) {
  const { canDo } = useCan();
  const change = usePartChange();
  const { data: makers = [] } = useCatalogue();
  const [values, setValues] = React.useState(() => initial(part));
  const [errors, setErrors] = React.useState({});
  const isNew = !part;

  React.useEffect(() => {
    if (open) {
      setValues(initial(part));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, part?.id]);

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };
  const typed = (field) => (e) => set(field)(e.target.value);
  const toggleModel = (id) => (on) => {
    setValues((v) => ({ ...v, modelIds: on === true ? [...v.modelIds, id] : v.modelIds.filter((m) => m !== id) }));
    setErrors(({ models: _, ...rest }) => rest);
  };

  async function submit(e) {
    e.preventDefault();
    e.stopPropagation(); // this form can sit inside the Receive parts form
    const found = validatePart(values);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`part-${first}`)?.focus();
      return;
    }
    const payload = {
      partNo: values.partNo.trim(),
      name: values.name.trim(),
      category: values.category,
      unit: values.unit,
      price: Number(values.price),
      reorderLevel: values.reorderLevel ? parseQty(values.reorderLevel, values.unit) : null,
      location: values.location.trim() || null,
      modelIds: values.allModels ? [] : values.modelIds,
    };
    try {
      const id = await change.mutateAsync((d) =>
        isNew ? d.create(payload, values.opening ? parseQty(values.opening, values.unit) : 0) : d.update(part.id, part.version, payload)
      );
      toast.success(isNew ? `${payload.name} added` : `${payload.name} saved`);
      onOpenChange(false);
      if (isNew) onSaved?.(id);
    } catch (err) {
      if (err.message.startsWith("Part number")) {
        setErrors({ partNo: err.message });
        document.getElementById("part-partNo")?.focus();
      } else toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{isNew ? "Add part" : `Edit ${part.name}`}</DialogTitle>
            <DialogDescription>{isNew ? "One spare part on your list. Its part number is used once." : "A new price is used from now on. Old bills keep theirs."}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Part number" required error={errors.partNo} hint="The maker's number" id="part-partNo">
                <Input value={values.partNo} onChange={typed("partNo")} maxLength={40} className="font-mono uppercase" autoComplete="off" spellCheck={false} />
              </FormField>
              <FormField label="Name" required error={errors.name} id="part-name">
                <Input value={values.name} onChange={typed("name")} maxLength={120} placeholder="e.g. Brake shoe set" autoComplete="off" />
              </FormField>
              <FormField label="Category" required error={errors.category} id="part-category">
                <SimpleSelect value={values.category} onValueChange={set("category")} options={toOptions(CATEGORIES)} placeholder="Choose a category" />
              </FormField>
              <FormField label="Sold by" required id="part-unit">
                <SimpleSelect value={values.unit} onValueChange={set("unit")} options={toOptions(UNITS)} />
              </FormField>
              <FormField label="Selling price" required error={errors.price} hint={`For one ${values.unit}`} id="part-price">
                <MoneyInput value={values.price} onChange={set("price")} />
              </FormField>
              {isNew && canDo("parts_manage") && (
                <FormField label="Stock you have now" optional error={errors.opening} hint="Already on your shelf" id="part-opening">
                  <Input value={values.opening} onChange={typed("opening")} inputMode="decimal" maxLength={9} placeholder="0" autoComplete="off" />
                </FormField>
              )}
              <FormField label="Reorder level" optional error={errors.reorderLevel} hint="Low stock at this number or below" id="part-reorderLevel">
                <Input value={values.reorderLevel} onChange={typed("reorderLevel")} inputMode="decimal" maxLength={9} autoComplete="off" />
              </FormField>
              <FormField label="Rack or bin" optional id="part-location">
                <Input value={values.location} onChange={typed("location")} maxLength={40} placeholder="e.g. R2, shelf 3" autoComplete="off" />
              </FormField>
            </div>
            <FieldGroup legend="Fits">
              <CheckboxField id="part-models" label="All models" checked={values.allModels} onCheckedChange={(on) => { set("allModels")(on === true); setErrors(({ models: _, ...rest }) => rest); }} />
              {!values.allModels && (
                <div className="mt-2 max-h-52 overflow-y-auto rounded-md border px-3 py-2">
                  {makers.length === 0 && <Text variant="small" tone="muted">No models in your catalogue yet.</Text>}
                  {makers.map((m) => (
                    <div key={m.id} role="group" aria-label={m.name} className="py-1">
                      <Text variant="small" className="font-semibold">{m.name}</Text>
                      <div className="grid sm:grid-cols-2">
                        {m.models.map((x) => (
                          <CheckboxField key={x.id} label={x.name} checked={values.modelIds.includes(x.id)} onCheckedChange={toggleModel(x.id)} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {errors.models && <Text variant="small" tone="danger" role="alert">{errors.models}</Text>}
            </FieldGroup>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={change.isPending}>{isNew ? "Add part" : "Save changes"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
