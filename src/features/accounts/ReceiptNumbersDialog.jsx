import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/form-field";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { toast } from "@/components/ui/toaster";
import { useMoneyChange } from "./queries";

/** Admin: who gives a receipt its number, the app or the paper receipt book. */
export function ReceiptNumbersDialog({ open, onOpenChange, manual }) {
  const change = useMoneyChange();
  const [value, setValue] = React.useState("app");
  React.useEffect(() => { if (open) setValue(manual ? "typed" : "app"); }, [open, manual]);

  async function submit(e) {
    e.preventDefault();
    try {
      await change.mutateAsync((d) => d.payments.setManualNumbers(value === "typed"));
      toast.success(value === "typed" ? "Receipt numbers are now typed by hand" : "The app now numbers the receipts");
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>Receipt numbers</DialogTitle>
            <DialogDescription>For everyone in your dealership, from the next payment on. Receipts already entered keep their numbers.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FieldGroup legend="Who gives the number?">
              <RadioGroup value={value} onValueChange={setValue}>
                <RadioOption value="app" label="The app" description="Numbers go up by one with each payment" />
                <RadioOption value="typed" label="The paper receipt" description="The number is typed with each payment, and missing ones are listed" />
              </RadioGroup>
            </FieldGroup>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button></DialogClose>
            <Button type="submit" loading={change.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
