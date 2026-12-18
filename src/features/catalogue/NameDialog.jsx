import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";

/**
 * Add or rename a manufacturer or variant: one name field.
 * secondaryAction: optional { label, onClick } shown at the left of the footer (e.g. "Hide variant").
 * onSubmit(name) returns a promise; a thrown error with code "duplicate" shows under the field.
 */
export function NameDialog({ open, onOpenChange, title, description, label, placeholder, initialName = "", submitLabel, pending, onSubmit, secondaryAction }) {
  const [name, setName] = React.useState(initialName);
  const [error, setError] = React.useState(null);
  const id = React.useId();

  React.useEffect(() => {
    if (open) {
      setName(initialName);
      setError(null);
    }
  }, [open, initialName]);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError(`Enter the ${label.toLowerCase()}.`);
      document.getElementById(id)?.focus();
      return;
    }
    try {
      await onSubmit(name.trim().replace(/\s+/g, " "));
      onOpenChange(false);
    } catch (err) {
      setError(err.message);
      document.getElementById(id)?.focus();
    }
  }

  return (
    <Dialog open={open} onOpenChange={pending ? undefined : onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <DialogBody>
            <FormField label={label} required error={error} id={id}>
              <Input value={name} onChange={(e) => { setName(e.target.value); setError(null); }} placeholder={placeholder} maxLength={80} autoComplete="off" />
            </FormField>
          </DialogBody>
          <DialogFooter>
            {secondaryAction && (
              <Button type="button" variant="ghost" className="text-destructive hover:text-destructive sm:mr-auto" disabled={pending} onClick={secondaryAction.onClick}>
                {secondaryAction.label}
              </Button>
            )}
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={pending}>{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
