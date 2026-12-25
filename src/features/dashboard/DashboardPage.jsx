import { format } from "date-fns";
import { MessageSquareText, CalendarCheck, FileText, Wrench, PackageCheck, RefreshCw, Wallet, Undo2, ClipboardCheck, Cog, ReceiptText } from "lucide-react";
import { useAuth } from "@/app/auth";
import { useCan } from "@/app/use-can";
import { ROLE_LABELS } from "@/domain/constants";
import { statusLabel } from "@/domain/statuses";
import { Heading, Text, Mono } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/dates";
import { cn, formatINR } from "@/lib/utils";
import { DueLabel } from "@/features/enquiries/DueLabel";
import { ServiceDueLabel } from "@/features/services/ServiceDueLabel";
import { serviceLine, vehicleLine } from "@/features/services/queries";
import { promisedText } from "@/features/workshop/labels";
import { bikeNo, cardNo, isLate } from "@/domain/jobCards";
import { useDashboard } from "./useDashboard";
import { DashCard } from "./DashCard";
import { StockInShowroom } from "./StockInShowroom";
import { Analysis } from "./Analysis";
import { ThisMonth } from "./ThisMonth";
import { DashboardSearch } from "./DashboardSearch";
import { WorkList } from "./WorkList";

const ROW = "grid grid-cols-2 gap-3 [&>*]:min-w-0 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2";
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const NOTE_TONES = { muted: "text-muted-foreground", accent: "font-semibold text-brand-orange-deep", danger: "font-semibold text-destructive" };
function Note({ tone = "muted", children }) {
  return <span className={cn("text-xs", NOTE_TONES[tone])}>{children}</span>;
}

/** A job card as a row of today's work. */
const jobItem = (c, when) => ({
  id: c.id, to: `/workshop?open=${c.id}`, name: `${bikeNo(c)} · ${c.customerName}`, mobile: c.customerMobile, line: `${c.modelName} · ${cardNo(c)}`, when,
});

export default function DashboardPage() {
  const { profile, dealer } = useAuth();
  const { can } = useCan();
  const isAdmin = profile.role === "admin";
  const firstName = profile.fullName.split(" ")[0];
  const d = useDashboard();
  const loading = d.isLoading;
  const shop = can("workshop_view"); // Workshop and parts
  const servicesCard = can("service_calls") && (
    <DashCard
      to="/services?tab=to_call"
      icon={Wrench}
      label="Services to call"
      value={d.toCall.length}
      note={d.servicesOverdue ? `${d.servicesOverdue} overdue` : "None overdue"}
      alert={d.servicesOverdue > 0}
      loading={loading}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level={1}>Welcome, {firstName}</Heading>
        <Text tone="muted" className="mt-1">
          {format(new Date(), "EEEE, dd/MM/yyyy")} · {ROLE_LABELS[profile.role]} · {dealer?.name}
        </Text>
      </div>

      {can("bookings_view") && <DashboardSearch customers={d.customers} vehicles={d.lists.vehicles} sales={d.lists.sales} loading={loading} />}

      {d.error && (
        <Card className="p-4">
          <EmptyState
            title="Couldn't load everything"
            description={d.error.message}
            action={<Button variant="outline" onClick={d.refetch}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        </Card>
      )}

      {can("enquiries") && <section aria-label="Summary" className={cn(ROW, can("accounts") ? "lg:grid-cols-3" : "lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none")}>
        {can("enquiries") && (
          <DashCard
            to="/enquiries?tab=due"
            icon={MessageSquareText}
            label="Follow-ups due"
            value={d.followUps.length}
            note={d.followUpsOverdue ? `${d.followUpsOverdue} overdue` : "None overdue"}
            alert={d.followUpsOverdue > 0}
            loading={loading}
          />
        )}
        {can("bookings_view") && (
          <DashCard
            to="/bookings?tab=needs_vehicle"
            icon={CalendarCheck}
            label="Bookings waiting"
            value={d.waiting.length}
            note={d.canBlock.length ? `${d.canBlock.length} can be blocked now` : "Waiting for stock"}
            loading={loading}
          />
        )}
        {can("bookings_view") && (
          <DashCard
            to="/bookings?tab=paperwork"
            icon={FileText}
            label="Paperwork pending"
            value={d.paperwork.length}
            note={`${d.insurancePending} waiting for insurance`}
            loading={loading}
          />
        )}
        {can("enquiries") && servicesCard}
        {can("accounts") && (
          <DashCard
            to="/accounts?tab=balance"
            icon={Wallet}
            label="Balance due"
            value={d.balanceDue.count}
            note={d.balanceDue.count ? `${formatINR(d.balanceDue.amount)} to come in` : "All sales paid"}
            loading={loading}
          />
        )}
        {can("accounts") && (
          <DashCard
            to="/accounts?tab=refund"
            icon={Undo2}
            label="Refund pending"
            value={d.refundPending.count}
            note={d.refundPending.count ? `${formatINR(d.refundPending.amount)} to pay back` : "Nothing to pay back"}
            loading={loading}
          />
        )}
      </section>}

      {(shop || !can("enquiries")) && (
        <section aria-label={can("enquiries") ? "Workshop and parts" : "Summary"} className="flex flex-col gap-3">
          {can("enquiries") && <Heading level={2}>Workshop and parts</Heading>}
          <div className={cn(ROW, "lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none")}>
            {!can("enquiries") && servicesCard}
            {can("workshop_view") && (
              <DashCard
                to="/workshop" icon={ClipboardCheck} label="Bikes in workshop" value={d.inWorkshop.length} loading={loading}
                note={d.jobsLate ? `${d.jobsLate} late` : "None late"} alert={d.jobsLate > 0}
              />
            )}
            {can("workshop_view") && (
              <DashCard
                to="/workshop?tab=ready" icon={PackageCheck} label="Ready for delivery" value={d.ready.length} loading={loading}
                note={d.ready.length ? "Waiting for the owner" : "None waiting"}
              />
            )}
            {can("parts_view") && (
              <DashCard
                to="/parts?tab=low" icon={Cog} label="Parts low stock" value={d.partsLow} loading={loading}
                note={d.partsOut ? `${d.partsOut} out of stock` : "None out of stock"} alert={d.partsOut > 0}
              />
            )}
            {can("parts_sales_view") && (
              <DashCard
                to="/parts-sales" icon={ReceiptText} label="Parts sales today" value={d.soldToday.count} loading={loading}
                note={d.soldToday.count ? `${d.soldToday.count === 1 ? "bill" : "bills"} · ${formatINR(d.soldToday.amount)}` : "Nothing sold yet"}
              />
            )}
          </div>
        </section>
      )}

      {!isAdmin && (
        <section aria-labelledby="today-work" className="flex flex-col gap-3">
          <Heading level={2} id="today-work">Today's work</Heading>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {can("enquiries") && (
              <WorkList
                title="Follow-ups"
                icon={MessageSquareText}
                loading={loading}
                seeAllTo="/enquiries?tab=due"
                empty="No follow-ups due. You're up to date."
                items={d.followUps.map((e) => ({
                  id: e.id,
                  to: `/enquiries?open=${e.id}`,
                  name: e.customerName,
                  mobile: e.customerMobile,
                  line: [e.modelName, e.variantName, e.colour].filter(Boolean).join(" · "),
                  when: <DueLabel enquiry={e} />,
                }))}
              />
            )}
            {can("bookings") && (
              <WorkList
                title="Bike in stock to block"
                icon={PackageCheck}
                loading={loading}
                seeAllTo="/bookings?tab=needs_vehicle"
                empty="No waiting booking has a matching bike in stock."
                items={d.canBlock.map((b) => ({
                  id: b.id,
                  to: `/bookings?open=${b.id}`,
                  name: b.customerName,
                  mobile: b.customerMobile,
                  line: `${b.modelName} · ${b.variantName} · ${b.colour}`,
                  when: <Note tone="accent">{plural(b.available, "matching bike")} in stock · booked {formatDate(b.bookedOn)}</Note>,
                }))}
              />
            )}
            {can("paperwork") && (
              <WorkList
                title="Paperwork"
                icon={FileText}
                loading={loading}
                seeAllTo="/bookings?tab=paperwork"
                empty="All paperwork is done."
                items={d.paperwork.map((r) => ({
                  id: r.id,
                  to: `/bookings?sale=${r.id}`,
                  name: r.customerName,
                  mobile: r.customerMobile,
                  line: <>{r.modelName} · <Mono>{r.chassisNo}</Mono></>,
                  when: <Note tone="accent">{statusLabel("paperwork", r.paperworkStatus)} · retailed {formatDate(r.retailDate)}</Note>,
                }))}
              />
            )}
            {can("workshop") && (
              <WorkList
                title="Promised today"
                icon={ClipboardCheck}
                loading={loading}
                seeAllTo="/workshop"
                empty="No bike promised for today is waiting."
                items={d.promisedToday.map((c) => jobItem(c, <Note tone={isLate(c) ? "danger" : "accent"}>{isLate(c) ? "Late: " : ""}{promisedText(c.promisedAt)}</Note>))}
              />
            )}
            {can("workshop") && (
              <WorkList
                title="Ready for delivery"
                icon={PackageCheck}
                loading={loading}
                seeAllTo="/workshop?tab=ready"
                empty="No bike is waiting for its owner."
                items={d.ready.map((c) => jobItem(c, <Note>Promised {promisedText(c.promisedAt)}</Note>))}
              />
            )}
            {can("service_calls") && (
              <WorkList
                title="Services to call"
                icon={Wrench}
                loading={loading}
                seeAllTo="/services?tab=to_call"
                empty="No services to call about."
                items={d.toCall.map((s) => ({
                  id: s.id,
                  to: `/services?open=${s.id}`,
                  name: `${s.customerName} · ${serviceLine(s)}`,
                  mobile: s.customerMobile,
                  line: <>{vehicleLine(s)} · <Mono>{s.registrationNo || s.chassisNo}</Mono></>,
                  when: <ServiceDueLabel service={s} />,
                }))}
              />
            )}
          </div>
        </section>
      )}

      <ThisMonth month={loading ? null : d.thisMonth} today={d.today} isAdmin={isAdmin} loading={loading} />

      {isAdmin && <Analysis today={d.today} {...d.lists} loading={loading} />}

      <StockInShowroom vehicles={d.lists.vehicles} loading={loading} />
    </div>
  );
}
