import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { subDays } from "date-fns";
import { History, RefreshCw } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { DatePicker } from "@/components/ui/date-picker";
import { SimpleSelect } from "@/components/ui/select";
import { toISODate } from "@/lib/dates";
import { useDealers } from "@/features/master/queries";
import { useActivity, KINDS, kindOf, actionInfo, entryLink } from "./queries";
import { when } from "./ActivityList";

const ALL = "all";

/** Admin: everything that happened in the dealership. Master: every dealer, including DealerDesk's own visits. */
export default function ActivityPage() {
  const { profile } = useAuth();
  const isMaster = profile.role === "master";
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [from, setFrom] = React.useState(() => subDays(new Date(), 29));
  const [to, setTo] = React.useState(() => new Date());
  const [dealerId, setDealerId] = React.useState(() => (isMaster && params.get("dealer")) || ALL);
  const { data: dealers = [] } = useDealers({ enabled: isMaster });

  const query = useActivity({
    from: toISODate(from),
    to: toISODate(to),
    dealerId: isMaster && dealerId !== ALL ? dealerId : null,
  });
  const entries = React.useMemo(() => (query.data?.pages ?? []).flatMap((p) => p.entries), [query.data]);

  const columns = React.useMemo(
    () => [
      {
        accessorKey: "createdAt",
        header: "When",
        meta: { variant: "muted", sortKind: "date", mobile: "line" },
        cell: ({ getValue }) => <span className="whitespace-nowrap">{when(getValue())}</span>,
      },
      { accessorKey: "summary", header: "What happened", meta: { mobile: "title" } },
      { id: "who", accessorKey: "actorName", header: "By" },
      ...(isMaster ? [{ id: "dealer", accessorFn: (e) => e.dealerName || "DealerDesk", header: "Dealer", meta: { variant: "muted" } }] : []),
      {
        id: "kind",
        accessorFn: kindOf,
        header: "Kind",
        meta: { mobile: "badge" },
        cell: ({ row }) => {
          const k = KINDS[kindOf(row.original)];
          return <Badge variant={k.tone} title={actionInfo(row.original.action).label}>{k.label}</Badge>;
        },
      },
    ],
    [isMaster]
  );

  const present = (list) => [...new Set(list)].sort();
  const kindOptions = Object.entries(KINDS)
    .filter(([k]) => entries.some((e) => kindOf(e) === k))
    .map(([value, k]) => ({ value, label: k.label }));
  const filters = [
    { columnId: "kind", label: "Kinds", options: kindOptions },
    { columnId: "who", label: "People", options: present(entries.map((e) => e.actorName)).map((n) => ({ value: n, label: n })) },
  ];

  const dealerOptions = [{ value: ALL, label: "All dealers" }, ...dealers.map((d) => ({ value: d.id, label: d.name }))];
  const open = (e) => {
    const to = entryLink(e, profile.role);
    if (to) navigate(to);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Activity log</Heading>
          <Text tone="muted" className="mt-1">
            {isMaster ? "Activity across all dealers, including DealerDesk's visits." : "Everything that happened in your dealership. Entries can't be changed."}
          </Text>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {isMaster && (
            <SimpleSelect aria-label="Dealer" className="w-auto min-w-44" value={dealerId} onValueChange={setDealerId} options={dealerOptions} />
          )}
          <DatePicker aria-label="From date" className="w-40" value={from} onChange={(d) => setFrom(d)} maxDate={to ?? new Date()} />
          <span className="pb-2.5 text-sm text-muted-foreground">to</span>
          <DatePicker aria-label="To date" className="w-40" value={to} onChange={(d) => setTo(d)} minDate={from ?? undefined} maxDate={new Date()} />
        </div>
      </div>

      {query.isError ? (
        <Card className="p-4">
          <EmptyState
            title="Couldn't load the activity log"
            description={query.error.message}
            action={<Button variant="outline" onClick={() => query.refetch()} loading={query.isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        </Card>
      ) : (
        <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
          <DataTable
            columns={columns}
            data={entries}
            loading={query.isLoading}
            getRowId={(e) => String(e.id)}
            searchPlaceholder="Search what happened or who…"
            searchLabel="Search the activity log"
            filters={filters}
            pageSize={50}
            onRowClick={open}
            rowLabel={(e) => `${e.summary}, by ${e.actorName}, ${when(e.createdAt)}`}
            emptyState={{
              icon: History,
              title: "Nothing in these dates",
              description: "Pick earlier dates to see older activity.",
            }}
          />
          {query.hasNextPage && (
            <div className="mt-4 flex justify-center">
              <Button variant="outline" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
                Load older entries
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
