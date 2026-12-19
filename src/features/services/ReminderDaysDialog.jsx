import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";
import { useServiceChange } from "./queries";

/** Admin: how many days before the due date a service becomes Due and shows in To call. */
export function ReminderDaysDialog({ open, onOpenChange, days }) {
  const change = useServiceChange();
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    if (open) {
      setValue(days == null ? "" : String(days));
      setError(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e) {
    e.preventDefault();
    const n = Number(value);
    if (value === "" || !Number.isInteger(n) || n < 0 || n > 60) {
      setError("Enter a number of days from 0 to 60.");
      document.getElementById("reminder-days")?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) => d.services.setReminderDays(n));
      toast.success(`Services now show as due ${n} ${n === 1 ? "day" : "days"} before the due date`);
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
            <DialogTitle>Service reminders</DialogTitle>
            <DialogDescription>How early a service shows up in To call, for everyone in your dealership.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormField label="Days before the due date" required error={error} hint="0 to 60. For example, 7 means a week before." id="reminder-days">
              <Input inputMode="numeric" value={value} onChange={(e) => { setValue(e.target.value.replace(/[^\d]/g, "")); setError(null); }} maxLength={2} autoFocus />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={change.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
