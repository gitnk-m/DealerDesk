import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SimpleSelect } from "@/components/ui/select";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";

const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
const newStep = (n) => ({ key: crypto.randomUUID(), name: `${ordinal(n)} service`, days: "", km: "", type: n <= 3 ? "free" : "paid" });
const fromService = (s) => ({ key: s.id, name: s.name, days: String(s.dueAfterDays), km: s.dueAfterKm ? String(s.dueAfterKm) : "", type: s.serviceType });
const TYPES = [{ value: "free", label: "Free" }, { value: "paid", label: "Paid" }];

function validate(name, steps) {
  const e = {};
  if (!name.trim()) e.name = "Enter the model name.";
  if (!steps.length) e.steps = "Add at least one service to the schedule.";
  steps.forEach((s, i) => {
    if (!s.name.trim()) e[`name-${i}`] = "Name this service.";
    const days = Number(s.days);
    if (!s.days || !Number.isInteger(days) || days < 1 || days > 3650) e[`days-${i}`] = "1 to 3650 days.";
    const km = Number(s.km);
    if (s.km && (!Number.isInteger(km) || km < 1 || km > 200000)) e[`km-${i}`] = "1 to 200000 km, or leave empty.";
  });
  return e;
}

/**
 * Add a model with its service schedule, or edit one (name and/or schedule).
 * onSave({ name, services, nameChanged, servicesChanged }) returns a promise.
 */
export function ModelDialog({ open, onOpenChange, manufacturer, model, pending, onSave }) {
  const isNew = !model;
  const [name, setName] = React.useState("");
  const [steps, setSteps] = React.useState([]);
  const [errors, setErrors] = React.useState({});

  React.useEffect(() => {
    if (!open) return;
    setName(model?.name ?? "");
    setSteps(model ? model.services.map(fromService) : [newStep(1), newStep(2), newStep(3)]);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, model?.id]);

  const clear = (key) => errors[key] && setErrors(({ [key]: _, ...rest }) => rest);
  const update = (i, field, key) => (value) => {
    setSteps((list) => list.map((s, j) => (j === i ? { ...s, [field]: value } : s)));
    clear(`${key}-${i}`);
  };
  const remove = (i) => {
    setSteps((list) => list.filter((_, j) => j !== i));
    setErrors({});
  };
  const add = () => {
    setSteps((list) => [...list, newStep(list.length + 1)]);
    clear("steps");
  };

  async function submit(e) {
    e.preventDefault();
    const found = validate(name, steps);
    setErrors(found);
    if (Object.keys(found).length) {
      const first = Object.keys(found)[0];
      document.getElementById(first === "steps" ? "model-add-service" : `model-${first}`)?.focus();
      return;
    }
    const services = steps.map((s) => ({
      name: s.name.trim(),
      dueAfterDays: Number(s.days),
      dueAfterKm: s.km ? Number(s.km) : null,
      serviceType: s.type,
    }));
    const before = model ? model.services.map(fromService).map(({ key, ...r }) => r) : null;
    const after = steps.map(({ key, ...r }) => ({ ...r, name: r.name.trim() }));
    try {
      await onSave({
        name: name.trim().replace(/\s+/g, " "),
        services,
        nameChanged: !model || model.name !== name.trim(),
        servicesChanged: !model || JSON.stringify(before) !== JSON.stringify(after),
      });
      onOpenChange(false);
    } catch (err) {
      if (err.code === "duplicate") {
        setErrors({ name: err.message });
        document.getElementById("model-name")?.focus();
      } else {
        toast.error(err.message);
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={pending ? undefined : onOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{isNew ? `Add ${manufacturer?.name} model` : `Edit ${model.name}`}</DialogTitle>
            <DialogDescription>
              {isNew
                ? "The service schedule creates each sold bike's services. Due dates count from the retail date."
                : "Schedule changes apply to bikes sold from now on. Bikes already sold keep their services."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormField label="Model name" required error={errors.name} id="model-name">
              <Input value={name} onChange={(e) => { setName(e.target.value); clear("name"); }} placeholder="e.g. Activa 6G" maxLength={80} autoComplete="off" />
            </FormField>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-semibold">Service schedule</legend>
              {steps.map((s, i) => (
                <div key={s.key} className="grid grid-cols-2 gap-3 rounded-md border p-3 sm:grid-cols-[1fr_7rem_7rem_6.5rem_auto] sm:items-start">
                  <FormField label="Service" required error={errors[`name-${i}`]} id={`model-name-${i}`} className="col-span-2 sm:col-span-1">
                    <Input value={s.name} onChange={(e) => update(i, "name", "name")(e.target.value)} maxLength={60} />
                  </FormField>
                  <FormField label="After days" required error={errors[`days-${i}`]} id={`model-days-${i}`}>
                    <Input type="number" inputMode="numeric" min={1} max={3650} value={s.days} onChange={(e) => update(i, "days", "days")(e.target.value)} />
                  </FormField>
                  <FormField label="Or km" optional error={errors[`km-${i}`]} id={`model-km-${i}`}>
                    <Input type="number" inputMode="numeric" min={1} value={s.km} onChange={(e) => update(i, "km", "km")(e.target.value)} />
                  </FormField>
                  <FormField label="Type" id={`model-type-${i}`}>
                    <SimpleSelect value={s.type} onValueChange={update(i, "type", "type")} options={TYPES} />
                  </FormField>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="justify-self-end sm:mt-6"
                    aria-label={`Remove ${s.name || `service ${i + 1}`}`}
                    onClick={() => remove(i)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              ))}
              {errors.steps && <Text variant="small" className="text-destructive">{errors.steps}</Text>}
              <Button type="button" id="model-add-service" variant="outline" size="sm" className="self-start" onClick={add}>
                <Plus aria-hidden="true" />
                Add service
              </Button>
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={pending}>{isNew ? "Add model" : "Save changes"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
