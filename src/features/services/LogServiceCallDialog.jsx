import * as React from "react";
import { addDays } from "date-fns";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, FieldGroup } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { SimpleSelect } from "@/components/ui/select";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import { toast } from "@/components/ui/toaster";
import { toISODate } from "@/lib/dates";
import { useServiceChange, SKIP_REASONS, serviceLine, inWorkshop } from "./queries";

const QUICK = [
  { label: "Tomorrow", days: 1 },
  { label: "In 3 days", days: 3 },
  { label: "In a week", days: 7 },
];

const SUBMIT = { follow_up: "Save call", done: "Mark done", skipped: "Mark skipped" };
const DONE_TOAST = { follow_up: "Call saved", done: "Service marked done", skipped: "Service marked skipped" };

/** Log a service call: call again on a date, mark the service done (date, km), or skipped (reason). */
export function LogServiceCallDialog({ open, onOpenChange, service }) {
  const change = useServiceChange();
  const [note, setNote] = React.useState("");
  const [outcome, setOutcome] = React.useState("follow_up");
  const [next, setNext] = React.useState(null);
  const [doneOn, setDoneOn] = React.useState(null);
  const [km, setKm] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [detail, setDetail] = React.useState("");
  const [errors, setErrors] = React.useState({});

  React.useEffect(() => {
    if (open) {
      setNote("");
      setOutcome("follow_up");
      setNext(null);
      setDoneOn(new Date());
      setKm("");
      setReason("");
      setDetail("");
      setErrors({});
    }
  }, [open, service?.id]);

  if (!service) return null;
  const held = inWorkshop(service);
  const clear = (k) => errors[k] && setErrors(({ [k]: _, ...rest }) => rest);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (!note.trim()) found.note = "Write what was discussed.";
    if (outcome === "follow_up" && !next) found.next = "Pick the date of the next call.";
    if (outcome === "done" && !doneOn) found.done = "Enter the date the service was done.";
    if (outcome === "done" && km && !/^\d{1,7}$/.test(km)) found.km = "Enter the km reading in numbers, like 812.";
    if (outcome === "skipped" && !reason) found.reason = "Choose why the service was skipped.";
    if (outcome === "skipped" && reason === "Other" && !detail.trim()) found.detail = "Say what the reason was.";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`service-call-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    const skipReason = reason === "Other" ? detail.trim() : detail.trim() ? `${reason}: ${detail.trim()}` : reason;
    try {
      await change.mutateAsync((d) =>
        d.services.logFollowUp(service.id, {
          note: note.trim(),
          outcome,
          nextFollowUpOn: outcome === "follow_up" ? toISODate(next) : null,
          doneOn: outcome === "done" ? toISODate(doneOn) : null,
          kmReading: outcome === "done" && km ? Number(km) : null,
          skipReason: outcome === "skipped" ? skipReason : null,
        })
      );
      toast.success(DONE_TOAST[outcome]);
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
            <DialogTitle>Log call</DialogTitle>
            <DialogDescription>{service.customerName} · {serviceLine(service)}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <FormField label="What was discussed?" required error={errors.note} id="service-call-note">
              <Textarea value={note} onChange={(e) => { setNote(e.target.value); clear("note"); }} rows={3} maxLength={2000} autoFocus />
            </FormField>
            <FieldGroup legend="What next?" required>
              <RadioGroup value={outcome} onValueChange={setOutcome}>
                <RadioOption value="follow_up" label="Call again" description="Pick when to call them next." />
                <RadioOption value="done" label="Service done" disabled={held} description={held ? `The bike is in the workshop: job card JC-${service.jobCardNo} closes the service at delivery.` : "The bike was serviced. This closes the service."} />
                <RadioOption value="skipped" label="Skipped" disabled={held} description="It won't be serviced here. This closes the service." />
              </RadioGroup>
            </FieldGroup>
            {outcome === "follow_up" && (
              <div className="flex flex-col gap-2">
                <FormField label="Next call" required error={errors.next} id="service-call-next">
                  <DatePicker value={next} onChange={(d) => { setNext(d); clear("next"); }} minDate={new Date()} />
                </FormField>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Quick dates">
                  {QUICK.map((q) => (
                    <Button key={q.days} type="button" variant="outline" onClick={() => { setNext(addDays(new Date(), q.days)); clear("next"); }}>
                      {q.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {outcome === "done" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Done on" required error={errors.done} id="service-call-done">
                  <DatePicker value={doneOn} onChange={(d) => { setDoneOn(d); clear("done"); }} maxDate={new Date()} />
                </FormField>
                <FormField label="Km reading" optional error={errors.km} hint="If the customer knows it." id="service-call-km">
                  <Input inputMode="numeric" value={km} onChange={(e) => { setKm(e.target.value.replace(/[^\d]/g, "")); clear("km"); }} maxLength={7} />
                </FormField>
              </div>
            )}
            {outcome === "skipped" && (
              <>
                <FormField label="Reason" required error={errors.reason} id="service-call-reason">
                  <SimpleSelect value={reason} onValueChange={(v) => { setReason(v); clear("reason"); }} options={SKIP_REASONS} placeholder="Choose a reason" />
                </FormField>
                <FormField label="Details" required={reason === "Other"} optional={reason !== "Other"} error={errors.detail} hint="For example: got it serviced at the company workshop in Vellore." id="service-call-detail">
                  <Input value={detail} onChange={(e) => { setDetail(e.target.value); clear("detail"); }} maxLength={200} />
                </FormField>
              </>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant={outcome === "skipped" ? "destructive" : "default"} loading={change.isPending}>
              {SUBMIT[outcome]}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
