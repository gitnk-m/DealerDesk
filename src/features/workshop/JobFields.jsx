import { set, startOfDay } from "date-fns";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SimpleSelect } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { JOB_TYPES, validateJob } from "@/domain/jobCards";
import { format } from "date-fns";

const TYPE_OPTIONS = Object.entries(JOB_TYPES).map(([value, label]) => ({ value, label }));
const at = (day, time) => {
  const [hours, minutes] = time.split(":").map(Number);
  return set(startOfDay(day), { hours, minutes });
};
// every half hour from 8:00 AM to 8:00 PM
const TIMES = Array.from({ length: 25 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const timeOption = (value) => ({ value, label: format(at(new Date(), value), "h:mm a") });

/** What is typed about a job, from a job card or empty. */
export const jobValues = (card) => ({
  km: card ? String(card.kmReading) : "",
  type: card?.jobType ?? "",
  day: card ? new Date(card.promisedAt) : new Date(),
  time: card ? format(new Date(card.promisedAt), "HH:mm") : "",
  complaints: card?.complaints.join("\n") ?? "",
});
export const promisedAt = (v) => (v.day && v.time ? at(v.day, v.time) : null);

/** { field: message }. The promised time must be ahead, unless it is the one already on the job card. */
export function jobErrors(v, card) {
  const when = promisedAt(v);
  const e = validateJob({ ...v, promisedAt: when });
  if (when && when < new Date() && !(card && when.getTime() === new Date(card.promisedAt).getTime())) e.promised = "This time has passed. Choose a later one.";
  return e;
}

/** Kilometres, type, promised time and complaints. `set(field)` returns the change handler. */
export function JobFields({ v, set: change, errors, kmHint }) {
  const times = TIMES.includes(v.time) || !v.time ? TIMES : [...TIMES, v.time].sort();
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Kilometre reading" required error={errors.km} hint={kmHint} id="job-km">
          <Input value={v.km} onChange={(e) => change("km")(e.target.value.replace(/\D/g, "").slice(0, 7))} inputMode="numeric" autoComplete="off" />
        </FormField>
        <FormField label="Type" required error={errors.type} id="job-type">
          <SimpleSelect options={TYPE_OPTIONS} value={v.type} onValueChange={change("type")} placeholder="Choose the type" />
        </FormField>
        <FormField label="Promised date" required error={errors.promised} id="job-promised">
          <DatePicker value={v.day} onChange={change("day")} minDate={new Date()} clearable={false} />
        </FormField>
        <FormField label="Promised time" required id="job-time">
          <SimpleSelect options={times.map(timeOption)} value={v.time} onValueChange={change("time")} placeholder="Choose the time" aria-invalid={errors.promised ? true : undefined} />
        </FormField>
      </div>
      <FormField label="Complaints" optional error={errors.complaints} hint="One on each line" id="job-complaints">
        <Textarea value={v.complaints} onChange={(e) => change("complaints")(e.target.value)} rows={4} />
      </FormField>
    </>
  );
}
