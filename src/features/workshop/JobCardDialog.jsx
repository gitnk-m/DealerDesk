import * as React from "react";
import { Copy, Pencil, Phone, RotateCcw, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Heading, Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { useAuth } from "@/app/auth";
import { useCan } from "@/app/use-can";
import { ROLE_LABELS } from "@/domain/constants";
import { JOB_TYPES, bikeNo, canWork, cardNo, jobBillText, nextService, partsTotal } from "@/domain/jobCards";
import { BILL_METHODS, lineAmount } from "@/domain/partBills";
import { formatDate } from "@/lib/dates";
import { formatINR, formatMobile } from "@/lib/utils";
import { useIsPhone } from "@/lib/use-media-query";
import { useLastDefined } from "@/lib/use-last-defined";
import { PartLineList, PartSearch, closeResultsFirst } from "@/features/parts/PartLines";
import { useParts } from "@/features/parts/queries";
import { PartsRead } from "./JobActionDialogs";
import { JobBadge, Promised } from "./labels";
import { useBikeVisits, useJobCard, useJobCardChange, useOpenServices } from "./queries";
import { useJobParts } from "./use-job-parts";

/** The working view of one job card. `onAction(type, card)`: "edit", "deliver", "cancel" or "reopen". */
export function JobCardDialog({ cardId, open, onClose, onAction }) {
  const { data: card, isLoading, isError, error } = useJobCard(useLastDefined(cardId ?? undefined));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="xl" onEscapeKeyDown={closeResultsFirst} onOpenAutoFocus={(e) => { e.preventDefault(); e.currentTarget.focus(); }}
        className="h-[min(54rem,calc(100dvh-2rem))] overflow-hidden outline-none max-md:h-dvh max-md:max-h-dvh max-md:w-screen max-md:max-w-none max-md:rounded-none max-md:border-0"
      >
        <DialogHeader className="border-b max-md:px-4 max-md:pt-4">
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-8">
            {card ? `${cardNo(card)} · ${bikeNo(card)}` : "Job card"}
            {card && <span className="flex gap-2 font-sans tracking-normal"><JobBadge card={card} /><Badge variant="neutral">{JOB_TYPES[card.jobType]}</Badge></span>}
          </DialogTitle>
          <DialogDescription>{card ? `${card.modelName}, ${card.colour} · ${card.kmReading.toLocaleString("en-IN")} km` : isLoading ? "Loading…" : "Not found"}</DialogDescription>
        </DialogHeader>
        {isLoading && <Skeleton className="m-5 h-64" />}
        {isError && <Text variant="small" tone="danger" className="p-5">{error.message}</Text>}
        {card && <Card key={card.id} card={card} onAction={onAction} />}
      </DialogContent>
    </Dialog>
  );
}

const Section = ({ title, children }) => (
  <section aria-label={title} className="flex shrink-0 flex-col gap-2.5">
    <Heading level={3}>{title}</Heading>
    {children}
  </section>
);
const Fact = ({ label, children }) => (
  <div className="text-sm">
    <div className="text-xs text-muted-foreground">{label}</div>
    {children}
  </div>
);
const Line = ({ label, strong, children }) => (
  <div className={strong ? "flex items-baseline justify-between gap-3 font-semibold" : "flex items-baseline justify-between gap-3 text-sm"}>
    <span className={strong ? undefined : "text-muted-foreground"}>{label}</span>
    <span className={strong ? "font-display text-2xl font-bold tabular-nums" : "tabular-nums"}>{children}</span>
  </div>
);

function Card({ card, onAction }) {
  const { dealer } = useAuth();
  const { canDo } = useCan();
  const phone = useIsPhone();
  const done = card.status === "delivered";
  const change = useJobCardChange();
  const { data: parts = [], isLoading: loadingParts } = useParts();
  const { data: visits = [] } = useBikeVisits(card);
  const { data: services = [] } = useOpenServices(done ? card.vehicleId : null);
  const lines = useJobParts(card, parts, (p) => change.mutateAsync((d) => d.setPart(card.id, p)));
  const searchRef = React.useRef(null);
  const [moving, setMoving] = React.useState(false);
  const may = canDo("workshop");
  const edit = may && canWork(card);
  const amountOf = (r) => (r.underWarranty || !r.qty ? 0 : lineAmount(r.part.price, r.qty));
  const total = edit ? lines.rows.reduce((t, r) => t + amountOf(r), 0) : partsTotal(card);

  async function move(status, message) {
    setMoving(true);
    try {
      if (!(await lines.flush())) {
        toast.error("Check the quantities in red first.");
        return;
      }
      await change.mutateAsync((d) => d.move(card.id, status));
      toast.success(message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setMoving(false);
    }
  }
  async function act(type) {
    if (await lines.flush()) onAction(type, card);
    else toast.error("Check the quantities in red first.");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(jobBillText(card, dealer.name, { money: formatINR, date: formatDate, next: nextService(card, services) }));
      toast.success("Bill copied. Paste it into WhatsApp.");
    } catch {
      toast.error("Couldn't copy the bill. Try again.");
    }
  }

  const actions = (
    <div className="flex shrink-0 flex-col gap-3 border-t bg-card px-4 pt-3 pb-4 md:bg-transparent md:px-5">
      <div className="flex flex-col gap-1">
        {done ? (
          <>
            <Line label="Parts">{formatINR(card.partsTotal)}</Line>
            <Line label="Labour">{formatINR(card.labour)}</Line>
            <Line label="Total" strong>{formatINR(card.total)}</Line>
          </>
        ) : (
          <>
            <Line label="Parts" strong>{formatINR(total)}</Line>
            {card.status !== "cancelled" && <Text variant="small" tone="muted">Labour is typed at delivery.</Text>}
          </>
        )}
      </div>
      {may && card.status === "open" && <Button loading={moving} onClick={() => move("in_progress", "Work started")}>Start work</Button>}
      {may && card.status === "in_progress" && <Button loading={moving} onClick={() => move("ready", `${cardNo(card)} is ready for delivery`)}>Mark ready for delivery</Button>}
      {may && card.status === "ready" && (
        <>
          <Button disabled={moving} onClick={() => onAction("deliver", card)}>Deliver</Button>
          <Button variant="ghost" loading={moving} onClick={() => move("in_progress", "Back to work")}>Back to work</Button>
        </>
      )}
      {done && <Button variant="outline" onClick={copy}><Copy aria-hidden="true" />Copy bill</Button>}
      {done && canDo("workshop_reopen") && <Button variant="ghost" onClick={() => onAction("reopen", card)}><RotateCcw aria-hidden="true" />Reopen</Button>}
    </div>
  );

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:grid md:grid-cols-[1fr_20rem] md:overflow-hidden">
        <div className="flex flex-col gap-6 px-4 py-4 max-md:shrink-0 md:min-h-0 md:overflow-y-auto md:px-5">
          {card.status === "cancelled" && <Text variant="small" tone="danger">Cancelled on {formatDate(card.cancelledOn)}: {card.cancelReason}</Text>}
          <Section title="Complaints">
            {card.complaints.length ? <ol className="list-decimal pl-5 text-sm leading-6">{card.complaints.map((c, i) => <li key={i} className="break-words">{c}</li>)}</ol> : <Text variant="small" tone="muted">None written down.</Text>}
          </Section>
          <Work card={card} edit={edit} change={change} />
          <Section title="Parts used">
            {edit ? (
              <>
                <PartSearch ref={searchRef} id="job-parts" parts={parts} lines={lines} counter emptyText={loadingParts ? "Loading the parts…" : "Not on your list."} />
                {lines.rows.length > 0 && <div className="shrink-0"><PartLineList lines={lines} searchRef={searchRef} amountOf={amountOf} warranty={card.jobType === "warranty"} /></div>}
              </>
            ) : <PartsRead card={card} />}
          </Section>
          <Notes card={card} edit={edit} change={change} />
        </div>
        <div className="flex flex-col max-md:shrink-0 max-md:border-t md:min-h-0 md:border-l md:bg-muted/50">
          <div className="flex flex-1 flex-col gap-4 px-4 py-4 md:min-h-0 md:overflow-y-auto md:px-5">
            <Fact label="Customer">
              <div className="font-semibold">{card.customerName}</div>
              <a href={`tel:+91${card.customerMobile}`} className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-2 hover:underline"><Phone aria-hidden="true" className="size-3.5" />{formatMobile(card.customerMobile)}</a>
            </Fact>
            {done ? (
              <Fact label="Bill">
                <div className="font-semibold">Bill {card.billNo}</div>
                <div className="text-muted-foreground">{formatDate(card.deliveredOn)}, {card.method ? `paid by ${BILL_METHODS[card.method]}` : "nothing to pay"}{ROLE_LABELS[card.deliveredByRole] && ` · by ${ROLE_LABELS[card.deliveredByRole]}`}</div>
              </Fact>
            ) : (
              <Fact label="Promised"><div className="font-semibold"><Promised card={card} /></div></Fact>
            )}
            <Fact label="Came in">
              {formatDate(new Date(card.createdAt))}{ROLE_LABELS[card.createdByRole] && ` · by ${ROLE_LABELS[card.createdByRole]}`}
            </Fact>
            {card.serviceName && (
              <Fact label="Scheduled service">
                <div>{card.serviceName}</div>
                {card.status !== "cancelled" && <div className="text-xs text-muted-foreground">{done ? "Marked done with this job card" : "Marked done at delivery"}</div>}
              </Fact>
            )}
            <Fact label="Bike">
              <div>{card.soldOn ? `Sold here on ${formatDate(card.soldOn)}` : "Outside bike"}</div>
              <div className="font-mono text-xs text-muted-foreground">{card.chassisNo}</div>
            </Fact>
            <Fact label="Earlier visits">
              {visits.length ? (
                <ul className="flex flex-col gap-1">
                  {visits.slice(0, 5).map((x) => <li key={x.id}>{formatDate(x.deliveredOn)} · {JOB_TYPES[x.jobType]} · {x.kmReading.toLocaleString("en-IN")} km</li>)}
                  {visits.length > 5 && <li className="text-muted-foreground">and {visits.length === 20 ? "more" : `${visits.length - 5} more`}</li>}
                </ul>
              ) : "None"}
            </Fact>
            {edit && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => act("edit")}><Pencil aria-hidden="true" />Edit details</Button>
                {!card.billNo && <Button variant="ghost" className="text-destructive" onClick={() => act("cancel")}>Cancel job card</Button>}
              </div>
            )}
          </div>
          {!phone && actions}
        </div>
      </div>
      {phone && actions}
    </>
  );
}

function Work({ card, edit, change }) {
  const [text, setText] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  async function run(fn) {
    setSaving(true);
    try {
      await change.mutateAsync(fn);
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }
  async function add(e) {
    e.preventDefault();
    if (!text.trim() || saving) return;
    if (await run((d) => d.addWork(card.id, text.trim()))) setText("");
  }
  return (
    <Section title="Work done">
      {card.work.length > 0 && (
        <ul aria-label="Work done" className="rounded-md border">
          {card.work.map((w) => (
            <li key={w.id} className="flex min-h-11 items-center justify-between gap-3 border-b px-3 text-sm last:border-b-0">
              <span className="min-w-0 py-2 break-words">{w.text}</span>
              {edit && <Button variant="ghost" size="icon" className="size-9" disabled={saving} aria-label={`Remove ${w.text}`} onClick={() => run((d) => d.removeWork(card.id, w.id))}><X aria-hidden="true" /></Button>}
            </li>
          ))}
        </ul>
      )}
      {edit ? (
        <form onSubmit={add} className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} readOnly={saving} aria-label="Add work done" placeholder="Type the work done, like General service" maxLength={200} autoComplete="off" />
          <Button type="submit" variant="outline" disabled={!text.trim() || saving}>Add</Button>
        </form>
      ) : !card.work.length && <Text variant="small" tone="muted">None written down.</Text>}
    </Section>
  );
}

/** Saved when the box is left, or the job card is closed. */
function Notes({ card, edit, change }) {
  const [text, setText] = React.useState(card.notes ?? "");
  const saved = React.useRef(card.notes ?? "");
  const latest = React.useRef();
  latest.current = async () => {
    if (!edit || text.trim() === saved.current.trim()) return;
    const before = saved.current;
    saved.current = text;
    try {
      await change.mutateAsync((d) => d.setNotes(card.id, text));
      toast.success("Notes saved");
    } catch (err) {
      saved.current = before;
      toast.error(err.message);
    }
  };
  React.useEffect(() => () => { latest.current(); }, []);
  return (
    <Section title="Notes for the customer">
      {edit ? (
        <Textarea value={text} onChange={(e) => setText(e.target.value)} onBlur={() => latest.current()} rows={2} maxLength={1000} aria-label="Notes for the customer" placeholder="For example: front tyre wearing out, change within 1,000 km" />
      ) : <Text variant="small" tone={card.notes ? undefined : "muted"} className="whitespace-pre-wrap">{card.notes ?? "None."}</Text>}
    </Section>
  );
}
