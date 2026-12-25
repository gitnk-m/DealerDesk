import * as React from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, SearchInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Skeleton } from "@/components/ui/skeleton";
import { Mono, Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { FIND_MIN, bikeNo, plate, toLines, validateBike } from "@/domain/jobCards";
import { formatDate } from "@/lib/dates";
import { formatMobile } from "@/lib/utils";
import { useCatalogue } from "@/features/catalogue/queries";
import { usePartCustomerName } from "@/features/parts-sales/queries";
import { JobFields, jobErrors, jobValues, promisedAt, serviceId } from "./JobFields";
import { useFindBikes, useJobCardChange, useOpenServices } from "./queries";

const FOCUS = ["registrationNo", "chassisNo", "engineNo", "modelName", "colour", "mobile", "name", "km", "type", "promised", "complaints"];
const about = (b) =>
  [
    b.soldOn ? `Sold here on ${formatDate(b.soldOn)}` : "Outside bike",
    b.visits > 0 && `${b.visits} earlier ${b.visits === 1 ? "visit" : "visits"}, last on ${formatDate(b.lastVisitOn)}`,
  ].filter(Boolean).join(" · ");

/** A bike comes in: find it or add it, then the customer and the job. onOpened(id) shows the job card.
 * `start` ({ chassisNo, serviceId, type }) opens it for a bike that came in for a scheduled service. */
export function CheckInDialog({ open, onOpenChange, onOpened, start }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <CheckIn start={start} onClose={() => onOpenChange(false)} onOpened={onOpened} />}
    </Dialog>
  );
}

function CheckIn({ start, onClose, onOpened }) {
  const [text, setText] = React.useState(start?.chassisNo ?? "");
  const [bike, setBike] = React.useState(null); // a found bike, or { isNew: true }
  const [seeking, setSeeking] = React.useState(Boolean(start)); // finding the bike of `start`
  const found = useFindBikes(start?.chassisNo ?? "", seeking);
  React.useEffect(() => {
    if (!seeking || found.isPending) return;
    setSeeking(false); // not found: the search shows why
    const b = found.data?.find((x) => x.chassisNo === start.chassisNo);
    if (b?.openCardId) {
      onClose();
      onOpened(b.openCardId);
    } else if (b) setBike(b);
  }, [seeking, found.isPending, found.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (seeking) {
    return (
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>New job card</DialogTitle>
          <DialogDescription>Finding the bike…</DialogDescription>
        </DialogHeader>
        <DialogBody><Skeleton className="h-64 w-full" /></DialogBody>
      </DialogContent>
    );
  }
  return bike ? (
    <JobForm bike={bike} start={bike.chassisNo === start?.chassisNo ? start : undefined} typed={text} onBack={() => setBike(null)} onClose={onClose} onOpened={onOpened} />
  ) : (
    <FindBike text={text} setText={setText} onPick={setBike} onOpenCard={(id) => { onClose(); onOpened(id); }} />
  );
}

function FindBike({ text, setText, onPick, onOpenCard }) {
  const [query, setQuery] = React.useState(plate(text));
  React.useEffect(() => {
    const timer = setTimeout(() => setQuery(plate(text)), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const ready = query.length >= FIND_MIN;
  const { data: bikes = [], isFetching, isError, error } = useFindBikes(query, ready);
  const settled = ready && query === plate(text) && !isFetching && !isError;
  return (
    <DialogContent size="lg">
      <DialogHeader>
        <DialogTitle>New job card</DialogTitle>
        <DialogDescription>Find the bike first. If it has never been here, add it.</DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        <SearchInput
          autoFocus type="text" aria-label="Find the bike" placeholder="Registration, chassis or mobile number…" autoComplete="off" spellCheck={false}
          value={text} onChange={(e) => setText(e.target.value)}
        />
        <div aria-live="polite" className="flex min-h-32 flex-col gap-3">
          {!ready && <Text variant="small" tone="muted">Type at least {FIND_MIN} letters or digits.</Text>}
          {isError && <Text variant="small" tone="danger">{error.message}</Text>}
          {ready && isFetching && <Skeleton className="h-16 w-full" />}
          {settled && bikes.length === 0 && <Text variant="small" tone="muted">No bike found with “{text.trim()}”.</Text>}
          {ready && !isFetching && bikes.length > 0 && (
            <ul aria-label="Bikes found" className="flex flex-col rounded-md border">
              {bikes.map((b) => (
                <li key={b.vehicleId ?? b.bikeId} className="border-b last:border-b-0">
                  <button
                    type="button" onClick={() => (b.openCardId ? onOpenCard(b.openCardId) : onPick(b))}
                    className="flex w-full cursor-pointer items-start justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                  >
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-semibold">{b.registrationNo ?? "Not registered yet"} <Mono className="text-xs font-normal text-muted-foreground">{b.chassisNo}</Mono></span>
                      <span>{b.modelName}, {b.colour}</span>
                      <span className="text-xs text-muted-foreground">{b.customerName && `${b.customerName}, ${formatMobile(b.customerMobile)} · `}{about(b)}</span>
                    </span>
                    {b.openCardId && <Badge variant="warning">In the workshop: JC-{b.openCardNo}</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {settled && <Button type="button" variant="outline" className="self-start" onClick={() => onPick({ isNew: true })}><Plus aria-hidden="true" />Add an outside bike</Button>}
        </div>
      </DialogBody>
      <DialogFooter><DialogClose asChild><Button type="button" variant="ghost">Cancel</Button></DialogClose></DialogFooter>
    </DialogContent>
  );
}

function JobForm({ bike, start, typed, onBack, onClose, onOpened }) {
  const change = useJobCardChange();
  const { data: makers = [] } = useCatalogue();
  const found = plate(typed);
  const known = Boolean(bike.customerMobile);
  const [v, setV] = React.useState(() => ({
    registrationNo: /^[A-Z]{2}[A-Z0-9]{4,10}$/.test(found) && !/^[A-Z]+$/.test(found) ? found : "", chassisNo: "", engineNo: "", modelName: "", colour: "",
    mobile: bike.customerMobile ?? (/^[6-9]\d{9}$/.test(found) ? found : ""), name: "",
    ...jobValues(null),
    ...(start && { type: start.type, service: start.serviceId }),
  }));
  const services = useOpenServices(bike.vehicleId);
  const [errors, setErrors] = React.useState({});
  const [other, setOther] = React.useState(!known); // the customer is typed, not the one on record
  const customer = usePartCustomerName(other ? v.mobile : "");
  const isNew = other && v.mobile.length === 10 && customer.isSuccess && !customer.data;

  const set = (field) => (value) => {
    setV((s) => ({ ...s, [field]: value }));
    const key = field === "day" || field === "time" ? "promised" : field;
    setErrors(({ [key]: _, ...rest }) => rest);
  };
  const text = (field) => ({ value: v[field], onChange: (e) => set(field)(e.target.value), autoComplete: "off" });
  const code = (field, max) => ({ ...text(field), onChange: (e) => set(field)(e.target.value.toUpperCase()), maxLength: max, className: "font-mono", spellCheck: false });

  async function submit(e) {
    e.preventDefault();
    const wrong = { ...(bike.isNew && validateBike(v)), ...jobErrors(v) };
    if (!/^[6-9]\d{9}$/.test(v.mobile)) wrong.mobile = "Enter a 10-digit mobile number.";
    else if (isNew && v.name.trim().length < 2) wrong.name = "Enter the customer's name.";
    setErrors(wrong);
    const first = FOCUS.find((f) => wrong[f]);
    if (first) {
      document.getElementById(`job-${first}`)?.focus();
      return;
    }
    if (bike.vehicleId && !services.isSuccess) {
      toast.error("Couldn't load the bike's scheduled services yet. Try again.");
      services.refetch();
      return;
    }
    try {
      const id = await change.mutateAsync((d) =>
        d.open({
          bike: bike.isNew
            ? { registrationNo: v.registrationNo, chassisNo: v.chassisNo, engineNo: v.engineNo, modelName: v.modelName, colour: v.colour }
            : bike.vehicleId ? { vehicleId: bike.vehicleId } : { bikeId: bike.bikeId },
          mobile: v.mobile, name: other ? v.name.trim() || null : null,
          km: Number(v.km), type: v.type, complaints: toLines(v.complaints), promisedAt: promisedAt(v),
          serviceId: serviceId(v, services.data ?? []),
        })
      );
      toast.success("Job card opened");
      onClose();
      onOpened(id);
    } catch (err) {
      if (err.message === "Enter the customer's name.") {
        setErrors({ mobile: "Couldn't check this number. Try again." });
        customer.refetch();
      } else toast.error(err.message);
    }
  }

  return (
    <DialogContent size="lg" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => change.isPending && e.preventDefault()}>
      <form onSubmit={submit} noValidate className="contents">
        <DialogHeader>
          <DialogTitle>{bike.isNew ? "New job card: outside bike" : `New job card: ${bikeNo(bike)}`}</DialogTitle>
          <DialogDescription>{bike.isNew ? "The bike is kept, so next time you only search for it." : `${bike.modelName}, ${bike.colour}. ${about(bike)}`}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {bike.isNew && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Registration number" required error={errors.registrationNo} id="job-registrationNo"><Input {...code("registrationNo", 16)} placeholder="TN25AB1234" /></FormField>
              <FormField label="Chassis number" required error={errors.chassisNo} hint="6 to 20 characters" id="job-chassisNo"><Input {...code("chassisNo", 24)} /></FormField>
              <FormField label="Engine number" required error={errors.engineNo} id="job-engineNo"><Input {...code("engineNo", 24)} /></FormField>
              <FormField label="Make and model" required error={errors.modelName} hint="Pick from your catalogue or type it" id="job-modelName"><Input {...text("modelName")} list="job-models" maxLength={80} /></FormField>
              <FormField label="Colour" required error={errors.colour} id="job-colour"><Input {...text("colour")} maxLength={40} /></FormField>
              <datalist id="job-models">{makers.flatMap((m) => m.models.map((x) => <option key={x.id} value={`${m.name} ${x.name}`} />))}</datalist>
            </div>
          )}
          {other ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Customer's mobile" required error={errors.mobile} hint={customer.data ? `Customer: ${customer.data}` : isNew ? "New customer" : "10 digits"} id="job-mobile">
                <Input value={v.mobile} onChange={(e) => set("mobile")(e.target.value.replace(/\D/g, "").slice(0, 10))} type="tel" inputMode="numeric" autoComplete="off" />
              </FormField>
              {isNew && <FormField label="Customer's name" required error={errors.name} id="job-name"><Input {...text("name")} maxLength={120} /></FormField>}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/50 px-4 py-2.5">
              <span className="flex flex-col text-sm"><span className="font-semibold">{bike.customerName}</span><span className="text-muted-foreground">{formatMobile(bike.customerMobile)}</span></span>
              <Button type="button" variant="ghost" onClick={() => { set("mobile")(""); setOther(true); }}>Different customer</Button>
            </div>
          )}
          <JobFields v={v} set={set} errors={errors} services={services.data} kmHint={bike.lastKm != null ? `Last visit: ${bike.lastKm.toLocaleString("en-IN")} km` : undefined} />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={change.isPending} onClick={onBack}><ArrowLeft aria-hidden="true" />Back</Button>
          <Button type="submit" loading={change.isPending}>Open job card</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
