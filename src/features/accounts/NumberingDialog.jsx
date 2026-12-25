import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/form-field";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { toast } from "@/components/ui/toaster";

/**
 * Admin: who gives a receipt (or parts bill) its number, the app or the paper book.
 * `noun`: "receipt" or "bill". `per`: what gets a number, "payment" or "bill". `note`: one more sentence. `save(on)` returns a promise.
 */
export function NumberingDialog({ open, onOpenChange, manual, noun, per, note, save, saving }) {
  const Noun = noun === "bill" ? "Bill" : "Receipt";
  const [value, setValue] = React.useState("app");
  React.useEffect(() => { if (open) setValue(manual ? "typed" : "app"); }, [open, manual]);

  async function submit(e) {
    e.preventDefault();
    try {
      await save(value === "typed");
      toast.success(value === "typed" ? `${Noun} numbers are now typed by hand` : `The app now numbers the ${noun}s`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={saving ? undefined : onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{Noun} numbers</DialogTitle>
            <DialogDescription>For everyone in your dealership, from the next {per} on. {Noun}s already entered keep their numbers.{note && ` ${note}`}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FieldGroup legend="Who gives the number?">
              <RadioGroup value={value} onValueChange={setValue}>
                <RadioOption value="app" label="The app" description={`Numbers go up by one with each ${per}`} />
                <RadioOption value="typed" label={`The paper ${noun}`} description={`The number is typed with each ${per}, and missing ones are listed`} />
              </RadioGroup>
            </FieldGroup>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={saving}>Cancel</Button></DialogClose>
            <Button type="submit" loading={saving}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
