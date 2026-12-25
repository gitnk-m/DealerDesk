import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { subDays } from "date-fns";
import { ClipboardCheck, Plus, RefreshCw } from "lucide-react";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { useCan } from "@/app/use-can";
import { JOB_TYPES, bikeNo, cardNo, isLate, jobTakings } from "@/domain/jobCards";
import { formatDate, toISODate } from "@/lib/dates";
import { formatINR, formatMobile } from "@/lib/utils";
import { useLastDefined } from "@/lib/use-last-defined";
import { CheckInDialog } from "./CheckInDialog";
import { DeliverDialog, EditJobDialog, JobReasonDialog } from "./JobActionDialogs";
import { JobCardDialog } from "./JobCardDialog";
import { JobBadge, Promised } from "./labels";
import { useActiveJobCards, useClosedJobCards } from "./queries";

const Two = ({ top, below }) => <span className="flex flex-col"><span>{top}</span><span className="text-xs font-normal text-muted-foreground">{below}</span></span>;
const COLUMNS = [
  {
    id: "bike", accessorFn: (c) => `${bikeNo(c)} ${c.chassisNo} ${cardNo(c)}`, header: "Registration", meta: { variant: "strong" },
    cell: ({ row: { original: c } }) => <Two top={c.registrationNo ?? "Not registered"} below={<span className="font-mono">{cardNo(c)}{!c.registrationNo && ` · ${c.chassisNo}`}</span>} />,
  },
  { accessorKey: "modelName", header: "Bike", cell: ({ row: { original: c } }) => <Two top={c.modelName} below={JOB_TYPES[c.jobType]} /> },
  {
    id: "customer", accessorFn: (c) => `${c.customerName} ${c.customerMobile}`, header: "Customer",
    cell: ({ row: { original: c } }) => <Two top={c.customerName} below={formatMobile(c.customerMobile)} />,
  },
  { accessorKey: "jobType", header: "Type" }, // hidden, for the filter
];
const STATUS = { accessorKey: "status", id: "status", header: "Status", cell: ({ row }) => <JobBadge card={row.original} /> };
const ACTIVE = [...COLUMNS, { accessorKey: "promisedAt", header: "Promised", meta: { variant: "muted", sortKind: "date" }, cell: ({ row }) => <Promised card={row.original} /> }, STATUS];
const DELIVERED = [
  ...COLUMNS,
  { accessorKey: "deliveredOn", header: "Delivered", meta: { variant: "muted", sortKind: "date" }, cell: ({ getValue }) => formatDate(getValue()) },
  { accessorKey: "billNo", header: "Bill no.", meta: { variant: "mono", sortKind: "number" } },
  { accessorKey: "total", header: "Total", meta: { align: "right" }, cell: ({ getValue }) => <strong>{formatINR(getValue())}</strong> },
];
const CANCELLED = [
  ...COLUMNS,
  { accessorKey: "cancelledOn", header: "Cancelled", meta: { variant: "muted", sortKind: "date" }, cell: ({ getValue }) => formatDate(getValue()) },
  { accessorKey: "cancelReason", header: "Reason" },
];
const TYPE_FILTER = [{ columnId: "jobType", label: "Types", options: Object.entries(JOB_TYPES).map(([value, label]) => ({ value, label })) }];

function List({ query, cards, columns, empty, onOpen }) {
  if (query.isError) {
    return (
      <Card className="p-4">
        <EmptyState
          title="Couldn't load the job cards" description={query.error.message}
          action={<Button variant="outline" onClick={() => query.refetch()} loading={query.isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
        />
      </Card>
    );
  }
  return (
    <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
      <DataTable
        columns={columns} data={cards} loading={query.isLoading} getRowId={(c) => c.id} pageSize={20}
        searchPlaceholder="Registration, mobile, name or job card…" searchLabel="Search job cards" filters={TYPE_FILTER} initialHidden={["jobType"]}
        onRowClick={(c) => onOpen(c.id)} rowLabel={(c) => `${cardNo(c)}, ${bikeNo(c)}, ${c.customerName}`}
        emptyState={{ icon: ClipboardCheck, ...empty }}
      />
    </Card>
  );
}

/** Delivered or cancelled job cards between two dates, the last 30 days at first. */
function Closed({ status, onOpen }) {
  const [from, setFrom] = React.useState(() => subDays(new Date(), 30));
  const [to, setTo] = React.useState(() => new Date());
  const query = useClosedJobCards({ status, from: toISODate(from), to: toISODate(to) });
  const cards = query.data ?? [];
  const money = jobTakings(cards);
  const delivered = status === "delivered";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <DatePicker aria-label="From date" className="w-40" value={from} onChange={setFrom} maxDate={to ?? new Date()} />
          <span className="text-sm text-muted-foreground">to</span>
          <DatePicker aria-label="To date" className="w-40" value={to} onChange={setTo} minDate={from ?? undefined} maxDate={new Date()} />
        </div>
        {delivered && query.isSuccess && (
          <Text variant="small"><strong>{formatINR(money.reduce((t, m) => t + m.amount, 0))}</strong> taken in · {money.map((m) => `${m.label} ${formatINR(m.amount)}`).join(" · ")}</Text>
        )}
      </div>
      <List
        query={query} cards={cards} columns={delivered ? DELIVERED : CANCELLED} onOpen={onOpen}
        empty={{ title: delivered ? "No bikes delivered" : "No cancelled job cards", description: "Pick other dates to see older ones." }}
      />
    </div>
  );
}

const EMPTY = {
  all: { title: "No bikes in the workshop", description: "Open a job card when a bike comes in." },
  open: { title: "Nothing waiting", description: "Bikes whose work hasn't started show here." },
  in_progress: { title: "No work in progress", description: "Bikes being worked on show here." },
  ready: { title: "No bikes ready", description: "Bikes waiting for their owner show here." },
};

/** The workshop: job cards from check-in to delivery. Service and Admin work; Backoffice looks. */
export default function WorkshopPage() {
  const { can, canDo } = useCan();
  const active = useActiveJobCards();
  const [params, setParams] = useSearchParams();
  const tab = ["all", "open", "in_progress", "ready", "delivered", "cancelled"].includes(params.get("tab")) ? params.get("tab") : "all";
  const [openId, setOpenId] = React.useState(params.get("open"));
  const [dialog, setDialog] = React.useState(null); // { type: "new" | "edit" | "deliver" | "cancel" | "reopen", card? }
  const shown = useLastDefined(dialog ?? undefined);
  const is = (type) => dialog?.type === type;
  const close = (o) => !o && setDialog(null);

  // links from the activity log can arrive while this page is already open
  const linkOpen = params.get("open");
  React.useEffect(() => { if (linkOpen) setOpenId(linkOpen); }, [linkOpen]);

  // "Came in" on the Services screen: the check-in form opens for that bike and service
  const came = params.get("came");
  const mayCheckIn = canDo("workshop");
  React.useEffect(() => {
    if (!came) return;
    if (mayCheckIn) setDialog({ type: "new", start: { chassisNo: came, serviceId: params.get("service"), type: params.get("type") } });
    setParams({}, { replace: true });
  }, [came, mayCheckIn]); // eslint-disable-line react-hooks/exhaustive-deps

  const cards = active.data ?? [];
  const lists = { all: cards, open: cards.filter((c) => c.status === "open"), in_progress: cards.filter((c) => c.status === "in_progress"), ready: cards.filter((c) => c.status === "ready") };
  const late = cards.filter((c) => isLate(c)).length;
  const count = (key) => (active.isSuccess ? lists[key].length : undefined);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Workshop</Heading>
          <Text tone="muted" className="mt-1">
            {active.isSuccess ? `${cards.length} ${cards.length === 1 ? "bike" : "bikes"} in the workshop${late ? ` · ${late} past the promised time` : ""}` : "Job cards from check-in to delivery."}
          </Text>
        </div>
        {can("workshop") && <Button disabled={!canDo("workshop")} onClick={() => setDialog({ type: "new" })}><Plus aria-hidden="true" />New job card</Button>}
      </div>

      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="all" count={count("all")}>In the workshop</TabsTrigger>
          <TabsTrigger value="open" count={count("open")}>Open</TabsTrigger>
          <TabsTrigger value="in_progress" count={count("in_progress")}>In progress</TabsTrigger>
          <TabsTrigger value="ready" count={count("ready")}>Ready</TabsTrigger>
          <TabsTrigger value="delivered">Delivered</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
        </TabsList>
        {Object.keys(EMPTY).map((key) => (
          <TabsContent key={key} value={key}><List query={active} cards={lists[key]} columns={ACTIVE} empty={EMPTY[key]} onOpen={setOpenId} /></TabsContent>
        ))}
        <TabsContent value="delivered"><Closed status="delivered" onOpen={setOpenId} /></TabsContent>
        <TabsContent value="cancelled"><Closed status="cancelled" onOpen={setOpenId} /></TabsContent>
      </Tabs>

      {/* the job card steps aside while another dialog is open */}
      <JobCardDialog cardId={openId} open={Boolean(openId) && !dialog} onClose={() => setOpenId(null)} onAction={(type, card) => setDialog({ type, card })} />
      <CheckInDialog open={is("new")} onOpenChange={close} onOpened={setOpenId} start={shown?.start} />
      <EditJobDialog open={is("edit")} onOpenChange={close} card={shown?.card} />
      <DeliverDialog open={is("deliver")} onOpenChange={close} card={shown?.card} />
      <JobReasonDialog
        kind={["cancel", "reopen"].includes(shown?.type) ? shown.type : null} open={is("cancel") || is("reopen")} onOpenChange={close} card={shown?.card}
      />
    </div>
  );
}
