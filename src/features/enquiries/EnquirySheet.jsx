import { Phone, MessageSquarePlus, ClipboardCheck, Pencil, CalendarClock, XCircle, CircleDot, BadgeCheck, Undo2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Text, Heading } from "@/components/ui/typography";
import { StatusBadge } from "@/components/ui/status-badge";
import { Timeline } from "@/components/ui/timeline";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/dates";
import { statusLabel } from "@/domain/statuses";
import { format } from "date-fns";
import { madeBy } from "@/features/activity/made-by";
import { useFollowUps } from "./queries";
import { DueLabel } from "./DueLabel";
import { formatMobile } from "@/lib/utils";

/** Follow-up entries that close or change the enquiry, rather than plan the next call. */
const FOLLOW_UP_KINDS = {
  lost: { title: "Marked lost", icon: XCircle, tone: "danger" },
  booked: { title: "Booked", icon: ClipboardCheck, tone: "success" },
  booking_cancelled: { title: "Booking cancelled", icon: XCircle, tone: "danger" },
  retailed: { title: "Retailed", icon: BadgeCheck, tone: "success" },
  bike_returned: { title: "Bike returned by customer", icon: Undo2, tone: "danger" },
};

const CLOSED_NOTES = {
  cancelled: "The booking for this enquiry was cancelled.",
  retailed: "This enquiry ended in a sale.",
};

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 border-b py-2.5 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** One enquiry: customer, interest, and every follow-up. Follow-ups are logged here. */
export function EnquirySheet({ open, onOpenChange, enquiry, canWrite, canBook, onLogFollowUp, onEdit, onBook }) {
  const { data: logs = [], isLoading } = useFollowUps(open ? enquiry?.id : null);
  if (!enquiry) return null;
  const isOpen = enquiry.status === "open";
  const interest = [enquiry.modelName, enquiry.variantName, enquiry.colour].filter(Boolean).join(" · ");

  const items = [
    ...logs.map((f) => {
      const kind = FOLLOW_UP_KINDS[f.outcome];
      return {
        id: f.id,
        title: kind ? kind.title : f.nextFollowUpOn ? `Next follow-up ${formatDate(f.nextFollowUpOn)}` : "Follow-up",
        description: f.note,
        meta: madeBy(f),
        icon: kind ? kind.icon : CalendarClock,
        tone: kind ? kind.tone : "default",
      };
    }),
    { id: "created", title: "Enquiry created", meta: format(new Date(enquiry.createdAt), "dd/MM/yyyy, h:mm a"), icon: CircleDot, tone: "info" },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size="lg">
        <SheetHeader>
          <SheetTitle>{enquiry.customerName}</SheetTitle>
          <SheetDescription>{interest}</SheetDescription>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <StatusBadge type="enquiry" status={enquiry.status} />
            {isOpen && <DueLabel enquiry={enquiry} />}
          </div>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          <dl>
            <Row label="Mobile">
              <a href={`tel:+91${enquiry.customerMobile}`} className="inline-flex items-center gap-1.5 font-medium text-brand-orange-deep underline-offset-4 hover:underline">
                <Phone aria-hidden="true" className="size-3.5" />
                {formatMobile(enquiry.customerMobile)}
              </a>
            </Row>
            <Row label="Interested in">{interest}</Row>
            <Row label="Source">{statusLabel("source", enquiry.source)}</Row>
            {enquiry.staffName && <Row label="Handled by">{enquiry.staffName}</Row>}
            {isOpen && <Row label="Next follow-up">{formatDate(enquiry.nextFollowUpOn)}</Row>}
            {enquiry.status === "lost" && <Row label="Lost because">{enquiry.lostReason}</Row>}
          </dl>
          <section aria-labelledby="follow-up-history" className="flex flex-col gap-3">
            <Heading level={3} id="follow-up-history">History</Heading>
            {isLoading ? <Skeleton className="h-16 w-full" /> : <Timeline items={items} />}
          </section>
        </SheetBody>
        {isOpen && canWrite && (
          <SheetFooter className="sm:justify-between">
            <Button variant="ghost" onClick={onEdit}>
              <Pencil aria-hidden="true" />
              Edit enquiry
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              {canBook && (
                <Button variant="outline" onClick={onBook}>
                  <ClipboardCheck aria-hidden="true" />
                  Book
                </Button>
              )}
              <Button onClick={onLogFollowUp}>
                <MessageSquarePlus aria-hidden="true" />
                Log follow-up
              </Button>
            </div>
          </SheetFooter>
        )}
        {!isOpen && (
          <SheetFooter>
            <Text variant="small" tone="muted">{CLOSED_NOTES[enquiry.status] ?? `This enquiry is ${statusLabel("enquiry", enquiry.status).toLowerCase()}.`} For a new interest, add a new enquiry.</Text>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}

