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
import { useSalesChange, LOST_REASONS } from "./queries";

const QUICK = [
  { label: "Tomorrow", days: 1 },
  { label: "In 3 days", days: 3 },
  { label: "In a week", days: 7 },
];

/** Log a call or visit: what was discussed, then follow up again on a date, or mark the enquiry lost. */
export function LogFollowUpDialog({ open, onOpenChange, enquiry }) {
  const change = useSalesChange();
  const [note, setNote] = React.useState("");
  const [outcome, setOutcome] = React.useState("follow_up");
  const [next, setNext] = React.useState(null);
  const [reason, setReason] = React.useState("");
  const [detail, setDetail] = React.useState("");
  const [errors, setErrors] = React.useState({});

  React.useEffect(() => {
    if (open) {
      setNote("");
      setOutcome("follow_up");
      setNext(null);
      setReason("");
      setDetail("");
      setErrors({});
    }
  }, [open]);

  if (!enquiry) return null;
  const clear = (k) => errors[k] && setErrors(({ [k]: _, ...rest }) => rest);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (!note.trim()) found.note = "Write what was discussed.";
    if (outcome === "follow_up" && !next) found.next = "Pick the date of the next follow-up.";
    if (outcome === "lost" && !reason) found.reason = "Choose why the enquiry was lost.";
    if (outcome === "lost" && reason === "Other" && !detail.trim()) found.detail = "Say what the reason was.";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`follow-up-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    const lostReason = reason === "Other" ? detail.trim() : detail.trim() ? `${reason}: ${detail.trim()}` : reason;
    try {
      await change.mutateAsync((d) =>
        d.enquiries.logFollowUp(enquiry.id, {
          note: note.trim(),
          outcome,
          nextFollowUpOn: outcome === "follow_up" ? toISODate(next) : null,
          lostReason: outcome === "lost" ? lostReason : null,
        })
      );
      toast.success(outcome === "lost" ? "Enquiry marked lost" : "Follow-up saved");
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
            <DialogTitle>Log follow-up</DialogTitle>
            <DialogDescription>{enquiry.customerName} · {enquiry.modelName}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <FormField label="What was discussed?" required error={errors.note} id="follow-up-note">
              <Textarea value={note} onChange={(e) => { setNote(e.target.value); clear("note"); }} rows={3} maxLength={2000} autoFocus />
            </FormField>
            <FieldGroup legend="What next?" required>
              <RadioGroup value={outcome} onValueChange={setOutcome}>
                <RadioOption value="follow_up" label="Follow up again" description="Pick when to call or meet them next." />
                <RadioOption value="lost" label="Mark lost" description="The customer won't buy. This closes the enquiry." />
              </RadioGroup>
            </FieldGroup>
            {outcome === "follow_up" ? (
              <div className="flex flex-col gap-2">
                <FormField label="Next follow-up" required error={errors.next} id="follow-up-next">
                  <DatePicker value={next} onChange={(d) => { setNext(d); clear("next"); }} minDate={new Date()} />
                </FormField>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Quick dates">
                  {QUICK.map((q) => (
                    <Button key={q.days} type="button" variant="outline" size="sm" onClick={() => { setNext(addDays(new Date(), q.days)); clear("next"); }}>
                      {q.label}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <FormField label="Reason" required error={errors.reason} id="follow-up-reason">
                  <SimpleSelect value={reason} onValueChange={(v) => { setReason(v); clear("reason"); }} options={LOST_REASONS} placeholder="Choose a reason" />
                </FormField>
                <FormField label="Details" required={reason === "Other"} optional={reason !== "Other"} error={errors.detail} hint="For example: bought a TVS Jupiter from another showroom." id="follow-up-detail">
                  <Input value={detail} onChange={(e) => { setDetail(e.target.value); clear("detail"); }} maxLength={200} />
                </FormField>
              </>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={change.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant={outcome === "lost" ? "destructive" : "default"} loading={change.isPending}>
              {outcome === "lost" ? "Mark lost" : "Save follow-up"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
