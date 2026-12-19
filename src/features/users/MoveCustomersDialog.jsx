import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField, FieldGroup } from "@/components/ui/form-field";
import { SimpleSelect } from "@/components/ui/select";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { toast } from "@/components/ui/toaster";
import { ROLE_LABELS } from "@/domain/constants";
import { useCustomersOf, useMoveCustomers } from "./queries";

const plural = (n) => `${n} customer${n === 1 ? "" : "s"}`;

/**
 * Admin moves customers (with all their enquiries, bookings, retails and services) from one person to another.
 * from: the user row; people: everyone in the dealership; reason is required and goes into the activity log.
 * forDisable: opened because they tried to disable `from`, so start with "all customers".
 */
export function MoveCustomersDialog({ open, onOpenChange, from, people, forDisable = false, onMoved }) {
  const [mode, setMode] = React.useState("all");
  const [customerId, setCustomerId] = React.useState("");
  const [toId, setToId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState({});
  const move = useMoveCustomers();
  const customers = useCustomersOf(from?.id, open && mode === "one");

  React.useEffect(() => {
    if (open) {
      setMode("all");
      setCustomerId("");
      setToId("");
      setReason(forDisable ? `${from?.fullName ?? "They"} no longer works here` : "");
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, from?.id, forDisable]);

  if (!from) return null;
  const targets = people.filter((p) => p.active && p.id !== from.id);

  const clear = (field) => errors[field] && setErrors(({ [field]: _, ...rest }) => rest);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (mode === "one" && !customerId) found.customer = "Choose the customer to move.";
    if (!toId) found.to = "Choose who gets the customers.";
    if (!reason.trim()) found.reason = "Give a reason. It is kept in the activity log.";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`move-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    const to = targets.find((t) => t.id === toId);
    try {
      const moved = await move.mutateAsync({
        fromId: from.id,
        toId,
        customerId: mode === "one" ? customerId : undefined,
        reason: reason.trim(),
      });
      toast.success(`Moved ${plural(moved)} to ${to.fullName}`);
      onOpenChange(false);
      onMoved?.();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={move.isPending ? undefined : onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>Move {from.fullName}'s customers</DialogTitle>
            <DialogDescription>
              {forDisable
                ? `${from.fullName} still has ${plural(from.customers)}. Move them to someone else first, then disable the login.`
                : "Their enquiries, bookings, sold vehicles and services move with them. The move is recorded in the activity log."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {!forDisable && (
              <FieldGroup legend="Which customers" required>
                <RadioGroup value={mode} onValueChange={(v) => { setMode(v); clear("customer"); }}>
                  <RadioOption value="all" label={`All ${plural(from.customers)}`} description="For example, when someone leaves." />
                  <RadioOption value="one" label="One customer" />
                </RadioGroup>
              </FieldGroup>
            )}
            {mode === "one" && (
              <FormField label="Customer" required error={errors.customer} id="move-customer">
                <SimpleSelect
                  value={customerId}
                  onValueChange={(v) => { setCustomerId(v); clear("customer"); }}
                  placeholder={customers.isLoading ? "Loading…" : "Choose a customer"}
                  disabled={customers.isLoading}
                  options={(customers.data ?? []).map((c) => ({ value: c.id, label: `${c.name} · ${c.mobile}` }))}
                />
              </FormField>
            )}
            <FormField label="Move to" required error={errors.to} id="move-to">
              <SimpleSelect
                value={toId}
                onValueChange={(v) => { setToId(v); clear("to"); }}
                placeholder={targets.length ? "Choose a person" : "No one else is active"}
                disabled={!targets.length}
                options={targets.map((t) => ({ value: t.id, label: `${t.fullName} (${ROLE_LABELS[t.role]})` }))}
              />
            </FormField>
            <FormField label="Reason" required error={errors.reason} id="move-reason">
              <Textarea value={reason} onChange={(e) => { setReason(e.target.value); clear("reason"); }} rows={2} maxLength={300} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={move.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={move.isPending}>Move customers</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
