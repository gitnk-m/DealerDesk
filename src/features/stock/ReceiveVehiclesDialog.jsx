import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { useAuth } from "@/app/auth";
import { toISODate } from "@/lib/dates";
import { VariantPicker } from "@/features/catalogue/VariantPicker";
import { VendorPicker } from "@/features/vendors/VendorPicker";
import { PartnerDialog } from "@/features/partners/PartnerDialog";
import { VENDOR_CONFIG } from "@/features/vendors/VendorsPage";
import { ColourPicker, colourSuggestions } from "./ColourPicker";
import { useVehicleChange, cleanCode, CHASSIS, ENGINE } from "./queries";

const newItem = (from) => ({ key: crypto.randomUUID(), variantId: from?.variantId ?? "", colour: from?.colour ?? "", chassisNo: "", engineNo: "" });

/** Codes already used by a vehicle the dealership holds (returned-to-vendor ones don't count). */
function usedCodes(vehicles) {
  const held = vehicles.filter((v) => v.status !== "returned_to_vendor");
  return { chassis: new Set(held.map((v) => v.chassisNo)), engine: new Set(held.map((v) => v.engineNo)) };
}

function validate({ vendorId, receivedOn, items }, vehicles) {
  const e = {};
  if (!vendorId) e.vendor = "Choose the vendor these bikes came from.";
  if (!receivedOn) e.receivedOn = "Choose the date they arrived.";
  const used = usedCodes(vehicles);
  const seen = { chassis: new Map(), engine: new Map() };
  items.forEach((it, i) => {
    const chassis = cleanCode(it.chassisNo);
    const engine = cleanCode(it.engineNo);
    if (!it.variantId) e[`variant-${i}`] = "Choose the model and variant.";
    if (!it.colour.trim()) e[`colour-${i}`] = "Choose or type the colour.";
    if (!CHASSIS.test(chassis)) e[`chassis-${i}`] = `17 letters and numbers (${chassis.length} entered).`;
    else if (used.chassis.has(chassis)) e[`chassis-${i}`] = "Already in your stock.";
    else if (seen.chassis.has(chassis)) e[`chassis-${i}`] = `Same as bike ${seen.chassis.get(chassis) + 1}.`;
    else seen.chassis.set(chassis, i);
    if (!ENGINE.test(engine)) e[`engine-${i}`] = "5 to 20 letters and numbers.";
    else if (used.engine.has(engine)) e[`engine-${i}`] = "Already in your stock.";
    else if (seen.engine.has(engine)) e[`engine-${i}`] = `Same as bike ${seen.engine.get(engine) + 1}.`;
    else seen.engine.set(engine, i);
  });
  return e;
}

/** Admin receives one delivery: a vendor, a date, and one or more bikes. Saved together or not at all. */
export function ReceiveVehiclesDialog({ open, onOpenChange, vehicles }) {
  const { dealer } = useAuth();
  const change = useVehicleChange();
  const [vendorId, setVendorId] = React.useState("");
  const [receivedOn, setReceivedOn] = React.useState(new Date());
  const [items, setItems] = React.useState([newItem()]);
  const [errors, setErrors] = React.useState({});
  const [addingVendor, setAddingVendor] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setVendorId("");
      setReceivedOn(new Date());
      setItems([newItem()]);
      setErrors({});
    }
  }, [open]);

  const clear = (key) => errors[key] && setErrors(({ [key]: _, ...rest }) => rest);
  const setItem = (i, field, errKey) => (value) => {
    setItems((list) => list.map((it, j) => (j === i ? { ...it, [field]: value } : it)));
    clear(`${errKey}-${i}`);
  };

  async function submit(e) {
    e.preventDefault();
    const found = validate({ vendorId, receivedOn, items }, vehicles);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`receive-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((v) =>
        v.receive({
          dealerId: dealer.id,
          vendorId,
          receivedOn: toISODate(receivedOn),
          items: items.map((it) => ({
            variantId: it.variantId,
            colour: it.colour.trim(),
            chassisNo: cleanCode(it.chassisNo),
            engineNo: cleanCode(it.engineNo),
          })),
        })
      );
      toast.success(items.length === 1 ? "1 vehicle added to stock" : `${items.length} vehicles added to stock`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
        <DialogContent size="lg">
          <form onSubmit={submit} noValidate className="contents">
            <DialogHeader>
              <DialogTitle>Receive vehicles</DialogTitle>
              <DialogDescription>
                One delivery from one vendor. Bookings waiting for the same variant and colour are notified.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
                <div className="flex flex-col gap-1.5">
                  <FormField label="Vendor" required error={errors.vendor} id="receive-vendor">
                    <VendorPicker value={vendorId} onChange={(v) => { setVendorId(v); clear("vendor"); }} />
                  </FormField>
                  <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setAddingVendor(true)}>
                    <Plus aria-hidden="true" />
                    Add vendor
                  </Button>
                </div>
                <FormField label="Received on" required error={errors.receivedOn} id="receive-receivedOn">
                  <DatePicker value={receivedOn} onChange={(d) => { setReceivedOn(d); clear("receivedOn"); }} maxDate={new Date()} clearable={false} />
                </FormField>
              </div>

              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2 text-sm font-semibold">
                  Bikes in this delivery <span className="font-normal text-muted-foreground">({items.length})</span>
                </legend>
                {items.map((it, i) => (
                  <div key={it.key} className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
                    <div className="flex items-center justify-between sm:col-span-2">
                      <Text variant="small" className="font-semibold">Bike {i + 1}</Text>
                      {items.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove bike ${i + 1}`}
                          onClick={() => { setItems((l) => l.filter((_, j) => j !== i)); setErrors({}); }}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                    <FormField label="Model and variant" required error={errors[`variant-${i}`]} id={`receive-variant-${i}`}>
                      <VariantPicker value={it.variantId} onChange={setItem(i, "variantId", "variant")} />
                    </FormField>
                    <FormField label="Colour" required error={errors[`colour-${i}`]} id={`receive-colour-${i}`}>
                      <ColourPicker value={it.colour} onChange={setItem(i, "colour", "colour")} suggestions={colourSuggestions(vehicles, it.variantId)} />
                    </FormField>
                    <FormField label="Chassis no." required error={errors[`chassis-${i}`]} hint="17 characters" id={`receive-chassis-${i}`}>
                      <Input
                        value={it.chassisNo}
                        onChange={(e) => setItem(i, "chassisNo", "chassis")(e.target.value)}
                        className="font-mono uppercase"
                        maxLength={24}
                        autoComplete="off"
                        spellCheck={false}
                      />
                    </FormField>
                    <FormField label="Engine no." required error={errors[`engine-${i}`]} id={`receive-engine-${i}`}>
                      <Input
                        value={it.engineNo}
                        onChange={(e) => setItem(i, "engineNo", "engine")(e.target.value)}
                        className="font-mono uppercase"
                        maxLength={24}
                        autoComplete="off"
                        spellCheck={false}
                      />
                    </FormField>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setItems((l) => [...l, newItem(l.at(-1))])}>
                  <Plus aria-hidden="true" />
                  Add another bike
                </Button>
                <Text variant="small" tone="muted">A new bike starts with the same model, variant and colour as the one before it.</Text>
              </fieldset>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={change.isPending}>Cancel</Button>
              </DialogClose>
              <Button type="submit" loading={change.isPending}>
                {items.length === 1 ? "Add to stock" : `Add ${items.length} bikes to stock`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <PartnerDialog
        open={addingVendor}
        onOpenChange={setAddingVendor}
        config={VENDOR_CONFIG}
        partner={null}
        onSaved={(v) => { setVendorId(v.id); clear("vendor"); }}
      />
    </>
  );
}
