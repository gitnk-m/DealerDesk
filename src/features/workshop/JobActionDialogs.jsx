import * as React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, MoneyInput } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceButtons } from "@/components/ui/radio-group";
import { FieldGroup, FormField } from "@/components/ui/form-field";
import { Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { bikeNo, cardNo, partsTotal, toLines } from "@/domain/jobCards";
import { BILL_METHODS } from "@/domain/partBills";
import { formatQty } from "@/domain/parts";
import { formatINR } from "@/lib/utils";
import { useManualBillNumbers } from "@/features/parts-sales/queries";
import { JobFields, jobErrors, jobValues, promisedAt, serviceId } from "./JobFields";
import { useJobCardChange, useOpenServices } from "./queries";

const METHOD_OPTIONS = Object.entries(BILL_METHODS).map(([value, label]) => ({ value, label }));

/** The parts of a job card, to read. */
export function PartsRead({ card }) {
  return (
    <ul aria-label="Parts used" className="rounded-md border">
      {card.parts.map((l) => (
        <li key={l.partId} className="flex items-start justify-between gap-3 border-b px-3 py-2.5 text-sm">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium">{l.name}</span>
            <span className="text-xs text-muted-foreground">{formatQty(l.quantity, l.unit)} × {formatINR(l.price)}{l.underWarranty && " · under warranty"}</span>
          </span>
          <span className="whitespace-nowrap tabular-nums">{formatINR(l.amount)}</span>
        </li>
      ))}
      <li className="flex justify-between gap-3 px-3 py-2.5 text-sm font-semibold"><span>{card.parts.length ? "Parts" : "No parts used"}</span><span className="tabular-nums">{formatINR(partsTotal(card))}</span></li>
    </ul>
  );
}

/** Labour, payment and the bill. The bike goes out. */
export function DeliverDialog({ open, onOpenChange, card }) {
  const change = useJobCardChange();
  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      {open && card && <DeliverForm card={card} change={change} onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function DeliverForm({ card, change, onClose }) {
  const { data: manual = false } = useManualBillNumbers();
  const askNumber = manual && !card.billNo;
  const [v, setV] = React.useState({ billNo: "", labour: card.labour == null ? "" : String(card.labour), method: card.method ?? "" });
  const [errors, setErrors] = React.useState({});
  const total = partsTotal(card) + Number(v.labour || 0);
  const free = v.labour !== "" && total === 0;
  const set = (field) => (value) => {
    setV((s) => ({ ...s, [field]: value }));
    setErrors(({ [field]: _, ...rest }) => rest);
  };

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (askNumber && !Number(v.billNo)) found.billNo = "Enter the number on the paper bill.";
    if (v.labour === "") found.labour = "Enter the labour, or 0 if there is none.";
    if (!free && !v.method) found.method = "Choose how it was paid.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`deliver-${first}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) =>
        d.deliver(card.id, { labour: Number(v.labour), total, method: free ? null : v.method, billNo: askNumber ? Number(v.billNo) : null })
      );
      toast.success(free ? `${cardNo(card)} delivered` : `${cardNo(card)} delivered: ${formatINR(total)}`);
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <DialogContent size="md">
      <form onSubmit={submit} noValidate className="contents">
        <DialogHeader>
          <DialogTitle>Deliver {cardNo(card)}</DialogTitle>
          <DialogDescription>{bikeNo(card)} · {card.customerName}{card.billNo ? ` · keeps bill ${card.billNo}` : ""}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <PartsRead card={card} />
          {askNumber && (
            <FormField label="Bill no." required error={errors.billNo} hint="The number printed on the paper bill" id="deliver-billNo">
              <Input value={v.billNo} onChange={(e) => set("billNo")(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={8} autoComplete="off" />
            </FormField>
          )}
          <FormField label="Labour" required error={errors.labour} hint="Type 0 if there is none" id="deliver-labour">
            <MoneyInput value={v.labour} onChange={set("labour")} maxLength={9} autoFocus={!askNumber} />
          </FormField>
          {free ? (
            <Text variant="small" tone="muted">Nothing to pay.</Text>
          ) : (
            <FieldGroup legend="Paid by" required error={errors.method}>
              <ChoiceButtons id="deliver-method" aria-label="Paid by" options={METHOD_OPTIONS} value={v.method} onChange={set("method")} />
            </FieldGroup>
          )}
        </DialogBody>
        <div className="flex items-baseline justify-between gap-3 border-t px-5 pt-3">
          <span className="font-semibold">Total</span>
          <span className="font-display text-2xl font-bold tabular-nums" aria-live="polite">{formatINR(total)}</span>
        </div>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>Not yet</Button></DialogClose>
          <Button type="submit" loading={change.isPending}>Save bill and deliver</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/** Corrects what was typed at check-in. */
export function EditJobDialog({ open, onOpenChange, card }) {
  const change = useJobCardChange();
  return (
    <Dialog open={open} onOpenChange={change.isPending ? undefined : onOpenChange}>
      {open && card && <EditForm card={card} change={change} onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function EditForm({ card: current, change, onClose }) {
  const [card] = React.useState(current); // as it was when the form opened, so a change made meanwhile is noticed
  const [v, setV] = React.useState(() => jobValues(card));
  const { data: services = [] } = useOpenServices(card.vehicleId);
  const [errors, setErrors] = React.useState({});
  const set = (field) => (value) => {
    setV((s) => ({ ...s, [field]: value }));
    const key = field === "day" || field === "time" ? "promised" : field;
    setErrors(({ [key]: _, ...rest }) => rest);
  };
  const losesWarranty = card.jobType === "warranty" && v.type !== "warranty" && card.parts.some((l) => l.underWarranty);

  async function submit(e) {
    e.preventDefault();
    const found = jobErrors(v, card);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`job-${first}`)?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) => d.update(card.id, card.version, { km: Number(v.km), type: v.type, complaints: toLines(v.complaints), promisedAt: promisedAt(v), serviceId: serviceId(v, services) }));
      toast.success(`${cardNo(card)} saved`);
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <DialogContent size="lg">
      <form onSubmit={submit} noValidate className="contents">
        <DialogHeader>
          <DialogTitle>Edit {cardNo(card)}</DialogTitle>
          <DialogDescription>{bikeNo(card)} · {card.customerName}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <JobFields v={v} set={set} errors={errors} services={services} />
          {losesWarranty && <Text variant="small" tone="danger">Its parts under warranty will be charged at their normal price.</Text>}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>Cancel</Button></DialogClose>
          <Button type="submit" loading={change.isPending}>Save</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

const REASONS = {
  cancel: {
    title: (c) => `Cancel ${cardNo(c)}?`, text: "For a job card opened by mistake. Its parts go back into stock. This can't be undone.",
    hint: "For example: opened twice.", confirm: "Cancel job card", keep: "Keep job card", done: "cancelled", destructive: true,
  },
  reopen: {
    title: (c) => `Reopen ${cardNo(c)}?`, text: "It goes back to Ready, so you can correct it and deliver it again. The bill keeps its number.",
    hint: "For example: wrong labour typed.", confirm: "Reopen job card", keep: "Leave it", done: "is ready again", destructive: false,
  },
};

/** Cancel or reopen a job card, with a reason. `kind`: "cancel" or "reopen". */
export function JobReasonDialog({ kind, open, onOpenChange, card }) {
  const change = useJobCardChange();
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (open) {
      setReason("");
      setError("");
    }
  }, [open]);
  if (!card || !kind) return null;
  const t = REASONS[kind];
  async function submit(e) {
    e.preventDefault();
    if (!reason.trim()) {
      setError("Give a reason. It is kept in the activity log.");
      document.getElementById("job-reason")?.focus();
      return;
    }
    try {
      await change.mutateAsync((d) => d[kind](card.id, reason.trim()));
      toast.success(`${cardNo(card)} ${t.done}`);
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
            <DialogTitle>{t.title(card)}</DialogTitle>
            <DialogDescription>{t.text}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormField label="Reason" required error={error} hint={t.hint} id="job-reason">
              <Textarea value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} maxLength={300} autoFocus />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={change.isPending}>{t.keep}</Button></DialogClose>
            <Button type="submit" variant={t.destructive ? "destructive" : "default"} loading={change.isPending}>{t.confirm}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
