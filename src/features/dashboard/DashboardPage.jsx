import { format } from "date-fns";
import { MessageSquareText, CalendarCheck, FileText, Wrench, PackageCheck, RefreshCw } from "lucide-react";
import { useAuth } from "@/app/auth";
import { ROLE_LABELS } from "@/domain/constants";
import { statusLabel } from "@/domain/statuses";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/dates";
import { DueLabel } from "@/features/enquiries/DueLabel";
import { ServiceDueLabel } from "@/features/services/ServiceDueLabel";
import { serviceLine, vehicleLine } from "@/features/services/queries";
import { useDashboard } from "./useDashboard";
import { DashCard } from "./DashCard";
import { StockInShowroom } from "./StockInShowroom";
import { Analysis } from "./Analysis";
import { WorkList } from "./WorkList";

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Note({ tone = "muted", children }) {
  return <span className={tone === "accent" ? "text-xs font-semibold text-brand-orange-deep" : "text-xs text-muted-foreground"}>{children}</span>;
}

export default function DashboardPage() {
  const { profile, dealer } = useAuth();
  const isAdmin = profile.role === "admin";
  const firstName = profile.fullName.split(" ")[0];
  const d = useDashboard();
  const loading = d.isLoading;

  const month = d.thisMonth;
  const monthLine = loading
    ? ""
    : [
        plural(month.enquiries, "enquiry", "enquiries"),
        plural(month.bookings, "booking"),
        `${month.retailed} retailed`,
        plural(month.servicesDone, "service") + " done",
      ].join(" · ");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level={1}>Welcome, {firstName}</Heading>
        <Text tone="muted" className="mt-1">
          {format(new Date(), "EEEE, dd/MM/yyyy")} · {ROLE_LABELS[profile.role]} · {dealer?.name}
        </Text>
      </div>

      {d.error && (
        <Card className="p-4">
          <EmptyState
            title="Couldn't load everything"
            description={d.error.message}
            action={<Button variant="outline" onClick={d.refetch}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        </Card>
      )}

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        <DashCard
          to="/enquiries?tab=due"
          icon={MessageSquareText}
          label="Follow-ups due"
          value={d.followUps.length}
          note={d.followUpsOverdue ? `${d.followUpsOverdue} overdue` : "None overdue"}
          alert={d.followUpsOverdue > 0}
          loading={loading}
        />
        <DashCard
          to="/bookings?tab=needs_vehicle"
          icon={CalendarCheck}
          label="Bookings waiting"
          value={d.waiting.length}
          note={d.canBlock.length ? `${d.canBlock.length} can be blocked now` : "Waiting for stock"}
          loading={loading}
        />
        <DashCard
          to="/bookings?tab=paperwork"
          icon={FileText}
          label="Paperwork pending"
          value={d.paperwork.length}
          note={`${d.insurancePending} waiting for insurance`}
          loading={loading}
        />
        <DashCard
          to="/services?tab=to_call"
          icon={Wrench}
          label="Services to call"
          value={d.toCall.length}
          note={d.servicesOverdue ? `${d.servicesOverdue} overdue` : "None overdue"}
          alert={d.servicesOverdue > 0}
          loading={loading}
        />
      </section>

      {!isAdmin && (
        <section aria-labelledby="today-work" className="flex flex-col gap-3">
          <Heading level={2} id="today-work">Today's work</Heading>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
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
                line: [e.modelName, e.variantName, e.colour].filter(Boolean).join(" · ") + (isAdmin ? ` · ${e.ownerName}` : ""),
                when: <DueLabel enquiry={e} />,
              }))}
            />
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
                line: `${b.modelName} · ${b.variantName} · ${b.colour}` + (isAdmin ? ` · ${b.ownerName}` : ""),
                when: <Note tone="accent">{plural(b.available, "matching bike")} in stock · booked {formatDate(b.bookedOn)}</Note>,
              }))}
            />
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
                line: `${r.modelName} · ${r.chassisNo}` + (isAdmin ? ` · ${r.ownerName}` : ""),
                when: <Note tone="accent">{statusLabel("paperwork", r.paperworkStatus)} · retailed {formatDate(r.retailDate)}</Note>,
              }))}
            />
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
                line: `${vehicleLine(s)} · ${s.registrationNo || s.chassisNo}` + (isAdmin ? ` · ${s.ownerName}` : ""),
                when: <ServiceDueLabel service={s} />,
              }))}
            />
          </div>
        </section>
      )}

      <section aria-labelledby="this-month">
        <Card className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-4">
          <Heading level={3} id="this-month">This month</Heading>
          <Text tone="muted">{monthLine}</Text>
        </Card>
      </section>

      <StockInShowroom vehicles={d.lists.vehicles} loading={loading} />

      {isAdmin && <Analysis today={d.today} {...d.lists} loading={loading} />}
    </div>
  );
}
