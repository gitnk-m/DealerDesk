import { useNavigate } from "react-router-dom";
import { Bike, Phone, PhoneCall, CalendarClock, CheckCircle2, XCircle, CircleDot, ArrowRight } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Heading, Mono, Text } from "@/components/ui/typography";
import { StatusBadge } from "@/components/ui/status-badge";
import { Timeline } from "@/components/ui/timeline";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/dates";
import { madeBy } from "@/features/activity/made-by";
import { useServiceFollowUps, vehicleLine, serviceLine, isOpen, inWorkshop } from "./queries";
import { ServiceDueLabel } from "./ServiceDueLabel";
import { formatMobile } from "@/lib/utils";

const CALL_KINDS = {
  done: { title: "Service done", icon: CheckCircle2, tone: "success" },
  skipped: { title: "Skipped", icon: XCircle, tone: "danger" },
};

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 border-b py-2.5 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** One service: customer, bike, when it's due, and every call. Calls are logged here, and "Came in" opens a job card. */
export function ServiceSheet({ open, onOpenChange, service: s, canWrite, canCheckIn, canSeeJob, canOpenSale, onLogCall }) {
  const navigate = useNavigate();
  const { data: logs = [], isLoading } = useServiceFollowUps(open ? s?.id : null);
  if (!s) return null;
  const km = s.dueAfterKm ? ` or ${s.dueAfterKm.toLocaleString("en-IN")} km` : "";

  const held = inWorkshop(s);
  const go = (url) => {
    onOpenChange(false);
    navigate(url);
  };

  const items = [
    ...logs.map((f) => {
      const kind = CALL_KINDS[f.outcome];
      return {
        id: f.id,
        title: kind ? kind.title : f.nextFollowUpOn ? `Call again ${formatDate(f.nextFollowUpOn)}` : "Call",
        description: f.note,
        meta: madeBy(f),
        icon: kind ? kind.icon : CalendarClock,
        tone: kind ? kind.tone : "default",
      };
    }),
    { id: "sold", title: `Bike sold · invoice ${s.invoiceNo}`, meta: formatDate(s.retailDate), icon: CircleDot, tone: "info" },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size="lg">
        <SheetHeader>
          <SheetTitle>{s.customerName}</SheetTitle>
          <SheetDescription>{serviceLine(s)} · {vehicleLine(s)}</SheetDescription>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <StatusBadge type="service" status={s.status} />
            {s.nextFollowUpOn && <ServiceDueLabel service={s} />}
          </div>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          <dl>
            <Row label="Mobile">
              <a href={`tel:+91${s.customerMobile}`} className="inline-flex items-center gap-1.5 font-medium text-brand-orange-deep underline-offset-4 hover:underline">
                <Phone aria-hidden="true" className="size-3.5" />
                {formatMobile(s.customerMobile)}
              </a>
            </Row>
            <Row label="Bike">{vehicleLine(s)}</Row>
            <Row label={s.registrationNo ? "Registration" : "Chassis no."}><Mono>{s.registrationNo || s.chassisNo}</Mono></Row>
            <Row label="Due">{formatDate(s.dueOn)}{km}</Row>
            {s.nextFollowUpOn && isOpen(s) && !held && <Row label="Next call">{formatDate(s.nextFollowUpOn)}</Row>}
            {s.outcome === "done" && <Row label="Done on">{formatDate(s.doneOn)}{s.kmReading != null ? ` · ${s.kmReading.toLocaleString("en-IN")} km` : ""}</Row>}
            {s.jobCardId && canSeeJob && (
              <Row label="Job card">
                <button type="button" onClick={() => go(`/workshop?open=${s.jobCardId}`)} className="cursor-pointer font-medium text-brand-orange-deep underline-offset-4 hover:underline">
                  JC-{s.jobCardNo}
                </button>
              </Row>
            )}
            {s.outcome === "skipped" && <Row label="Skipped because">{s.skipReason}</Row>}
          </dl>

          <section aria-labelledby="service-history" className="flex flex-col gap-3">
            <Heading level={3} id="service-history">Calls</Heading>
            {isLoading ? <Skeleton className="h-20 w-full" /> : <Timeline items={items} />}
          </section>

          {canOpenSale && (
            <Button variant="outline" className="self-start" onClick={() => go(`/bookings?sale=${s.retailId}`)}>
              Open sale
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </SheetBody>
        <SheetFooter>
          {isOpen(s) ? (
            canWrite && (
              <>
                {canCheckIn && !held && (
                  <Button variant="outline" onClick={() => go(`/workshop?${new URLSearchParams({ came: s.chassisNo, service: s.id, type: s.serviceType })}`)}>
                    <Bike aria-hidden="true" />
                    Came in
                  </Button>
                )}
                <Button onClick={onLogCall}>
                  <PhoneCall aria-hidden="true" />
                  Log call
                </Button>
              </>
            )
          ) : (
            <Text variant="small" tone="muted">
              {s.outcome === "cancelled" ? "Cancelled because the customer returned the bike." : "This service is closed."}
            </Text>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
