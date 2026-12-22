import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { RefreshCw, Wrench, Phone, PartyPopper, ChevronRight, BellRing } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Heading, Text, Mono } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { SimpleSelect } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { STATUS_LABELS, statusLabel } from "@/domain/statuses";
import { formatDate } from "@/lib/dates";
import { todayISO } from "@/features/enquiries/queries";
import { useServices, useReminderDays, callState, callDate, vehicleLine, serviceLine, isOpen } from "./queries";
import { ServiceDueLabel } from "./ServiceDueLabel";
import { ServicePanel } from "./ServicePanel";
import { ReminderDaysDialog } from "./ReminderDaysDialog";
import { formatMobile } from "@/lib/utils";

const ALL = "all";
const byCallDate = (a, b) => callDate(a).localeCompare(callDate(b)) || a.customerName.localeCompare(b.customerName);

/** A tappable service row: who, which service, when, and a call button. */
function ServiceItem({ service: s, showOwner, onOpen }) {
  return (
    <li className="flex items-center gap-2 border-b last:border-b-0">
      <button
        type="button"
        onClick={() => onOpen(s.id)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md px-2 py-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-semibold">{s.customerName} <span className="font-normal text-muted-foreground">· {serviceLine(s)}</span></span>
          <span className="truncate text-[13px] text-muted-foreground">
            {vehicleLine(s)} · <Mono>{s.registrationNo || s.chassisNo}</Mono>
            {showOwner && ` · ${s.ownerName}`}
          </span>
          <ServiceDueLabel service={s} />
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
      <Button asChild variant="outline" size="icon" className="mr-1 shrink-0">
        <a href={`tel:+91${s.customerMobile}`} aria-label={`Call ${s.customerName}`}>
          <Phone aria-hidden="true" />
        </a>
      </Button>
    </li>
  );
}

function ServiceGroup({ title, tone, items, showOwner, onOpen }) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-1" aria-label={`${title}: ${items.length}`}>
      <Text variant="caption" tone={tone}>{title} ({items.length})</Text>
      <ul>{items.map((s) => <ServiceItem key={s.id} service={s} showOwner={showOwner} onOpen={onOpen} />)}</ul>
    </section>
  );
}

export default function ServicesPage() {
  const { profile, dealer, access } = useAuth();
  const isAdmin = profile.role === "admin";
  const { data: all = [], isLoading, isError, error, refetch, isFetching } = useServices();
  const { data: reminderDays } = useReminderDays(profile.dealerId ?? dealer?.id);
  const [params, setParams] = useSearchParams();
  const openId = params.get("open");
  const setOpenId = (id) => setParams(id ? { open: id } : {}, { replace: !id });
  const [tab, setTab] = React.useState(() => (["to_call", "upcoming", "closed", "all"].includes(params.get("tab")) ? params.get("tab") : "to_call"));
  const [owner, setOwner] = React.useState(ALL);
  const [editingDays, setEditingDays] = React.useState(false);

  const rows = owner === ALL ? all : all.filter((s) => s.ownerName === owner);
  const today = todayISO();
  const overdue = rows.filter((s) => callState(s, today) === "overdue").sort(byCallDate);
  const due = rows.filter((s) => callState(s, today) === "due").sort(byCallDate);
  const upcoming = rows.filter((s) => callState(s, today) === "upcoming").sort(byCallDate);
  const closed = rows.filter((s) => !isOpen(s));
  const toCall = overdue.length + due.length;

  const columns = React.useMemo(
    () => [
      {
        id: "customer",
        accessorFn: (s) => `${s.customerName} ${s.customerMobile}`,
        header: "Customer",
        meta: { variant: "strong" },
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{row.original.customerName}</span>
            <span className="text-xs font-normal text-muted-foreground">{formatMobile(row.original.customerMobile)}</span>
          </span>
        ),
      },
      { id: "service", accessorFn: serviceLine, header: "Service" },
      {
        id: "vehicle",
        accessorFn: (s) => `${vehicleLine(s)} ${s.registrationNo ?? ""} ${s.chassisNo}`,
        header: "Bike",
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{vehicleLine(row.original)}</span>
            <Mono className="text-xs text-muted-foreground">{row.original.registrationNo || row.original.chassisNo}</Mono>
          </span>
        ),
      },
      ...(isAdmin ? [{ accessorKey: "ownerName", header: "Executive", meta: { variant: "muted" } }] : []),
      {
        accessorKey: "dueOn",
        header: "Due",
        meta: { variant: "muted" },
        cell: ({ row }) =>
          row.original.outcome === "done" ? `Done ${formatDate(row.original.doneOn)}` : formatDate(row.original.dueOn),
      },
      { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge type="service" status={getValue()} /> },
    ],
    [isAdmin]
  );

  const statusOptions = (keys) => keys.map((k) => ({ value: k, label: STATUS_LABELS.service[k] }));
  const table = (data, keys, empty) => (
    <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
      <DataTable
        columns={columns}
        data={data}
        loading={isLoading}
        getRowId={(s) => s.id}
        searchPlaceholder="Name, mobile, registration or chassis…"
        searchLabel="Search services"
        filters={[{ columnId: "status", label: "Statuses", options: statusOptions(keys) }]}
        pageSize={20}
        onRowClick={(s) => setOpenId(s.id)}
        rowLabel={(s) => `${s.customerName}, ${s.name}, ${statusLabel("service", s.status)}`}
        emptyState={empty}
      />
    </Card>
  );

  const ownerOptions = [{ value: ALL, label: "All executives" }, ...[...new Set(all.map((s) => s.ownerName))].sort().map((n) => ({ value: n, label: n }))];
  const subtitle = isLoading || isError
    ? "Service schedules and service follow-ups."
    : `${overdue.length} overdue · ${due.length} due · ${upcoming.length} upcoming`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Services</Heading>
          <Text tone="muted" className="mt-1">{subtitle}</Text>
        </div>
        {isAdmin && all.length > 0 && (
          <SimpleSelect aria-label="Filter by executive" className="w-auto min-w-44" value={owner} onValueChange={setOwner} options={ownerOptions} />
        )}
      </div>

      {reminderDays != null && (
        <div className="-mt-3 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          <BellRing aria-hidden="true" className="size-4" />
          <span>Services show as due {reminderDays} {reminderDays === 1 ? "day" : "days"} before the due date.</span>
          {isAdmin && access === "full" && (
            <Button variant="link" size="sm" className="h-10 px-0" onClick={() => setEditingDays(true)}>Change</Button>
          )}
        </div>
      )}

      {isError ? (
        <Card className="p-4">
          <EmptyState
            title="Couldn't load the services"
            description={error.message}
            action={<Button variant="outline" onClick={() => refetch()} loading={isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        </Card>
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="to_call" count={isLoading ? undefined : toCall}>To call</TabsTrigger>
            <TabsTrigger value="upcoming" count={isLoading ? undefined : upcoming.length}>Upcoming</TabsTrigger>
            <TabsTrigger value="closed" count={isLoading ? undefined : closed.length}>Closed</TabsTrigger>
            <TabsTrigger value="all" count={isLoading ? undefined : rows.length}>All services</TabsTrigger>
          </TabsList>
          <TabsContent value="to_call">
            <Card className="flex flex-col gap-5 p-4">
              {isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : toCall === 0 ? (
                <EmptyState
                  icon={rows.length ? PartyPopper : Wrench}
                  title={rows.length ? "No services to call about" : "No services yet"}
                  description={rows.length ? "You're up to date. Services coming up are in the next tab." : "Services are scheduled when a bike is retailed, from its model's service schedule."}
                />
              ) : (
                <>
                  <ServiceGroup title="Overdue" tone="danger" items={overdue} showOwner={isAdmin} onOpen={setOpenId} />
                  <ServiceGroup title="Due now" tone="accent" items={due} showOwner={isAdmin} onOpen={setOpenId} />
                </>
              )}
            </Card>
          </TabsContent>
          <TabsContent value="upcoming">
            <Card className="p-4">
              {isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : upcoming.length === 0 ? (
                <EmptyState icon={Wrench} title="Nothing upcoming" description="Services not yet due, and calls planned for later days, show here." />
              ) : (
                <ul>{upcoming.map((s) => <ServiceItem key={s.id} service={s} showOwner={isAdmin} onOpen={setOpenId} />)}</ul>
              )}
            </Card>
          </TabsContent>
          <TabsContent value="closed">
            {tab === "closed" && table(closed, ["done", "skipped", "cancelled"], { icon: Wrench, title: "No closed services yet", description: "Services marked done or skipped show here." })}
          </TabsContent>
          <TabsContent value="all">
            {tab === "all" && table(rows, Object.keys(STATUS_LABELS.service), { icon: Wrench, title: "No services yet", description: "Services are scheduled when a bike is retailed." })}
          </TabsContent>
        </Tabs>
      )}

      <ServicePanel serviceId={openId} onClose={() => setOpenId(null)} services={all} />
      <ReminderDaysDialog open={editingDays} onOpenChange={setEditingDays} days={reminderDays} />
    </div>
  );
}
