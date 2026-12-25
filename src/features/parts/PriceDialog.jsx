import * as React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";
import { parsePrice } from "@/domain/parts";
import { formatINR } from "@/lib/utils";
import { usePartChange } from "./queries";

/** Only the selling price of a part, for logins that can't edit its other details. */
export function PriceDialog({ open, onOpenChange, part }) {
  const change = usePartChange();
  return (
    <Dialog open={open && Boolean(part)} onOpenChange={change.isPending ? undefined : onOpenChange}>
      {part && <PriceForm part={part} change={change} onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function PriceForm({ part, change, onClose }) {
  const [price, setPrice] = React.useState(String(part.price));
  const [error, setError] = React.useState("");

  async function submit(e) {
    e.preventDefault();
    const value = parsePrice(price);
    if (!value) {
      setError("Enter the price in whole rupees.");
      document.getElementById("new-price")?.focus();
      return;
    }
    if (value === part.price) return onClose();
    try {
      await change.mutateAsync((d) => d.setPrice(part.id, part.price, value));
      toast.success(`${part.name} is now ${formatINR(value)}`);
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <DialogContent size="sm">
      <form onSubmit={submit} noValidate className="contents">
        <DialogHeader>
          <DialogTitle>Change price</DialogTitle>
          <DialogDescription>{part.name}, now {formatINR(part.price)}. New bills use the new price; old bills keep theirs.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FormField label="Selling price" required error={error} hint={`For one ${part.unit}`} id="new-price">
            <MoneyInput value={price} onChange={(v) => { setPrice(v); setError(""); }} maxLength={9} onFocus={(e) => e.target.select()} />
          </FormField>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button></DialogClose>
          <Button type="submit" loading={change.isPending}>Save price</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
