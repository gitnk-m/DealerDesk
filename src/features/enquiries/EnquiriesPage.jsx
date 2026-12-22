import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, RefreshCw, MessageSquareText, Phone, PartyPopper, ChevronRight } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { STATUS_LABELS, statusLabel } from "@/domain/statuses";
import { formatDate } from "@/lib/dates";
import { useEnquiries, dueState, todayISO } from "./queries";
import { NewEnquiryDialog } from "./NewEnquiryDialog";
import { EnquiryPanel } from "./EnquiryPanel";
import { DueLabel } from "./DueLabel";
import { formatMobile } from "@/lib/utils";

const options = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));

/** A tappable follow-up row: who, what, when, and a call button. */
function FollowUpItem({ enquiry, showOwner, onOpen }) {
  return (
    <li className="flex items-center gap-2 border-b last:border-b-0">
      <button
        type="button"
        onClick={() => onOpen(enquiry.id)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md px-2 py-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-semibold">{enquiry.customerName}</span>
          <span className="truncate text-[13px] text-muted-foreground">
            {[enquiry.modelName, enquiry.variantName, enquiry.colour].filter(Boolean).join(" · ")}
            {showOwner && ` · ${enquiry.ownerName}`}
          </span>
          <DueLabel enquiry={enquiry} />
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
      <Button asChild variant="outline" size="icon" className="mr-1 shrink-0">
        <a href={`tel:+91${enquiry.customerMobile}`} aria-label={`Call ${enquiry.customerName}`}>
          <Phone aria-hidden="true" />
        </a>
      </Button>
    </li>
  );
}

function FollowUpGroup({ title, tone, items, showOwner, onOpen }) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-1" aria-label={`${title}: ${items.length}`}>
      <Text variant="caption" tone={tone}>{title} ({items.length})</Text>
      <ul>{items.map((e) => <FollowUpItem key={e.id} enquiry={e} showOwner={showOwner} onOpen={onOpen} />)}</ul>
    </section>
  );
}

export default function EnquiriesPage() {
  const { profile, access } = useAuth();
  const isAdmin = profile.role === "admin";
  const canWrite = access === "full";
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = useEnquiries();
  const [creating, setCreating] = React.useState(false);
  const [params, setParams] = useSearchParams();
  const openId = params.get("open");
  const setOpenId = (id) => setParams(id ? { open: id } : {}, { replace: !id });
  const [tab, setTab] = React.useState(() => (["due", "upcoming", "all"].includes(params.get("tab")) ? params.get("tab") : "due"));

  const today = todayISO();
  const byDate = (a, b) => a.nextFollowUpOn.localeCompare(b.nextFollowUpOn) || a.customerName.localeCompare(b.customerName);
  const open = rows.filter((e) => e.status === "open");
  const overdue = open.filter((e) => dueState(e, today) === "overdue").sort(byDate);
  const dueToday = open.filter((e) => dueState(e, today) === "today").sort(byDate);
  const upcoming = open.filter((e) => dueState(e, today) === "upcoming").sort(byDate);

  const columns = React.useMemo(
    () => [
      {
        id: "customer",
        accessorFn: (e) => `${e.customerName} ${e.customerMobile}`,
        header: "Customer",
        meta: { variant: "strong" },
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{row.original.customerName}</span>
            <span className="text-xs font-normal text-muted-foreground">{formatMobile(row.original.customerMobile)}</span>
          </span>
        ),
      },
      {
        id: "interest",
        accessorFn: (e) => [e.modelName, e.variantName, e.colour].filter(Boolean).join(" · "),
        header: "Interested in",
      },
      { accessorKey: "source", header: "Source", meta: { variant: "muted" }, cell: ({ getValue }) => statusLabel("source", getValue()) },
      ...(isAdmin ? [{ accessorKey: "ownerName", header: "Executive", meta: { variant: "muted" } }] : []),
      {
        accessorKey: "nextFollowUpOn",
        header: "Next follow-up",
        sortUndefined: "last",
        cell: ({ row }) => (row.original.status === "open" ? <DueLabel enquiry={row.original} /> : <span className="text-muted-foreground">{formatDate(row.original.closedAt?.slice(0, 10))}</span>),
      },
      { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge type="enquiry" status={getValue()} /> },
    ],
    [isAdmin]
  );

  const ownerOptions = [...new Set(rows.map((e) => e.ownerName))].sort().map((n) => ({ value: n, label: n }));
  const filters = [
    { columnId: "status", label: "Statuses", options: options(STATUS_LABELS.enquiry) },
    ...(isAdmin ? [{ columnId: "ownerName", label: "Executives", options: ownerOptions }] : []),
    { columnId: "source", label: "Sources", options: options(STATUS_LABELS.source) },
  ];

  const dueCount = overdue.length + dueToday.length;
  const subtitle = isLoading || isError
    ? "Customers, enquiries and follow-ups."
    : `${open.length} open ${open.length === 1 ? "enquiry" : "enquiries"} · ${dueCount} follow-up${dueCount === 1 ? "" : "s"} due`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Enquiries</Heading>
          <Text tone="muted" className="mt-1">{subtitle}</Text>
        </div>
        <Button onClick={() => setCreating(true)} disabled={!canWrite}>
          <Plus aria-hidden="true" />
          New enquiry
        </Button>
      </div>

      {isError ? (
        <Card className="p-4">
          <EmptyState
            title="Couldn't load the enquiries"
            description={error.message}
            action={<Button variant="outline" onClick={() => refetch()} loading={isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        </Card>
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="due" count={isLoading ? undefined : dueCount}>Follow-ups due</TabsTrigger>
            <TabsTrigger value="upcoming" count={isLoading ? undefined : upcoming.length}>Upcoming</TabsTrigger>
            <TabsTrigger value="all" count={isLoading ? undefined : rows.length}>All enquiries</TabsTrigger>
          </TabsList>
          <TabsContent value="due">
            <Card className="flex flex-col gap-5 p-4">
              {isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : dueCount === 0 ? (
                <EmptyState
                  icon={rows.length ? PartyPopper : MessageSquareText}
                  title={rows.length ? "No follow-ups due" : "No enquiries yet"}
                  description={rows.length ? "You're up to date. Upcoming follow-ups are in the next tab." : "Add one with New enquiry when a customer walks in or calls."}
                />
              ) : (
                <>
                  <FollowUpGroup title="Overdue" tone="danger" items={overdue} showOwner={isAdmin} onOpen={setOpenId} />
                  <FollowUpGroup title="Today" tone="accent" items={dueToday} showOwner={isAdmin} onOpen={setOpenId} />
                </>
              )}
            </Card>
          </TabsContent>
          <TabsContent value="upcoming">
            <Card className="p-4">
              {isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : upcoming.length === 0 ? (
                <EmptyState icon={MessageSquareText} title="Nothing upcoming" description="Follow-ups planned for later days show here." />
              ) : (
                <ul>{upcoming.map((e) => <FollowUpItem key={e.id} enquiry={e} showOwner={isAdmin} onOpen={setOpenId} />)}</ul>
              )}
            </Card>
          </TabsContent>
          <TabsContent value="all">
            <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
              <DataTable
                columns={columns}
                data={rows}
                loading={isLoading}
                getRowId={(e) => e.id}
                searchPlaceholder="Name, mobile or model…"
                searchLabel="Search enquiries"
                filters={filters}
                pageSize={20}
                onRowClick={(e) => setOpenId(e.id)}
                rowLabel={(e) => `${e.customerName}, ${e.modelName}, ${statusLabel("enquiry", e.status)}`}
                emptyState={{ icon: MessageSquareText, title: "No enquiries yet", description: "Add one with New enquiry." }}
              />
            </Card>
          </TabsContent>
        </Tabs>
      )}

      <NewEnquiryDialog open={creating} onOpenChange={setCreating} onCreated={setOpenId} />
      <EnquiryPanel enquiryId={openId} onClose={() => setOpenId(null)} enquiries={rows} />
    </div>
  );
}
