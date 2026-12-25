import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { startOfWeek, subMonths } from "date-fns";
import { Hash, Plus, ReceiptText, RefreshCw } from "lucide-react";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { useCan } from "@/app/use-can";
import { BILL_METHODS, billState, takings } from "@/domain/partBills";
import { formatDate, toISODate } from "@/lib/dates";
import { formatINR, formatMobile } from "@/lib/utils";
import { useLastDefined } from "@/lib/use-last-defined";
import { MissingNumbers } from "@/features/accounts/MissingNumbers";
import { NumberingDialog } from "@/features/accounts/NumberingDialog";
import { BILL_STATES, BillBadge, BillPanel } from "./BillPanel";
import { NewSaleDialog } from "./NewSaleDialog";
import { ReturnDialog } from "./ReturnDialog";
import { useManualBillNumbers, useMissingBillNumbers, usePartBillChange, usePartBills, usePartReturns } from "./queries";

const COLUMNS = [
  { accessorKey: "number", header: "Bill no.", meta: { variant: "mono", sortKind: "number" } },
  {
    id: "customer",
    accessorFn: (b) => (b.customerName ? `${b.customerName} ${b.customerMobile}` : "Walk-in customer"),
    header: "Customer",
    meta: { variant: "strong" },
    cell: ({ row: { original: b } }) =>
      b.customerName ? (
        <span className="flex flex-col">
          <span>{b.customerName}</span>
          <span className="text-xs font-normal text-muted-foreground">{formatMobile(b.customerMobile)}</span>
        </span>
      ) : <span className="font-normal text-muted-foreground">Walk-in customer</span>,
  },
  {
    id: "lines",
    accessorFn: (b) => b.lines.map((l) => `${l.name} ${l.partNo}`).join(" "),
    header: "Parts",
    enableSorting: false,
    cell: ({ row: { original: b } }) => (b.lines.length === 1 ? b.lines[0].name : `${b.lines[0]?.name} and ${b.lines.length - 1} more`),
  },
  { accessorKey: "soldOn", header: "Date", meta: { variant: "muted", sortKind: "date" }, cell: ({ getValue }) => formatDate(getValue()) },
  { accessorKey: "method", header: "Paid by", cell: ({ getValue }) => BILL_METHODS[getValue()] },
  { accessorKey: "total", header: "Total", meta: { align: "right" }, cell: ({ getValue }) => <strong>{formatINR(getValue())}</strong> },
  { id: "status", accessorFn: billState, header: "Status", cell: ({ row }) => <BillBadge bill={row.original} /> },
];

/** The money taken in these dates, then the bills. */
function Bills({ range, onOpen, empty, children }) {
  const { data: bills = [], isLoading, isError, error, refetch, isFetching } = usePartBills(range);
  const returns = usePartReturns(range);
  if (isError || returns.isError) {
    return (
      <Card className="p-4">
        <EmptyState
          title="Couldn't load the bills" description={(error ?? returns.error).message}
          action={<Button variant="outline" onClick={() => { refetch(); returns.refetch(); }} loading={isFetching || returns.isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
        />
      </Card>
    );
  }
  const ready = !isLoading && !returns.isLoading;
  const money = takings(bills, returns.data ?? []);
  const back = (returns.data ?? []).reduce((t, r) => t + r.total, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {children}
        {ready && (
          <Text variant="small">
            <strong>{formatINR(money.reduce((t, m) => t + m.amount, 0))}</strong> taken in · {money.map((m) => `${m.label} ${formatINR(m.amount)}`).join(" · ")}
            {back > 0 && ` (after ${formatINR(back)} given back)`}
          </Text>
        )}
      </div>
      <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
        <DataTable
          columns={COLUMNS} data={bills} loading={isLoading} getRowId={(b) => b.id} pageSize={20}
          searchPlaceholder="Bill no., name, mobile or part…" searchLabel="Search parts bills"
          filters={[
            { columnId: "method", label: "Methods", options: Object.entries(BILL_METHODS).map(([value, label]) => ({ value, label })) },
            { columnId: "status", label: "Statuses", options: BILL_STATES },
          ]}
          onRowClick={(b) => onOpen(b.id)} rowLabel={(b) => `Bill ${b.number}, ${b.customerName ?? "walk-in customer"}, ${formatINR(b.total)}`}
          emptyState={{ icon: ReceiptText, title: "No parts bills", description: empty }}
        />
      </Card>
    </div>
  );
}

function AllBills({ onOpen }) {
  const [from, setFrom] = React.useState(() => subMonths(new Date(), 3));
  const [to, setTo] = React.useState(() => new Date());
  return (
    <Bills range={{ from: toISODate(from), to: toISODate(to) }} onOpen={onOpen} empty="Pick earlier dates to see older bills.">
      <div className="flex flex-wrap items-center gap-2">
        <DatePicker aria-label="From date" className="w-40" value={from} onChange={setFrom} maxDate={to ?? new Date()} />
        <span className="text-sm text-muted-foreground">to</span>
        <DatePicker aria-label="To date" className="w-40" value={to} onChange={setTo} minDate={from ?? undefined} maxDate={new Date()} />
      </div>
    </Bills>
  );
}

/** Counter sales of spare parts. Service and Admin sell; Backoffice looks. */
export default function PartsSalesPage() {
  const { can, canDo } = useCan();
  const change = usePartBillChange();
  const { data: manual = false } = useManualBillNumbers();
  const { data: gaps = [], ...missing } = useMissingBillNumbers(manual);
  const [params, setParams] = useSearchParams();
  const tabs = ["today", "week", "all", ...(manual ? ["missing"] : [])];
  const tab = tabs.includes(params.get("tab")) ? params.get("tab") : "today";
  const [openId, setOpenId] = React.useState(params.get("open"));
  const [dialog, setDialog] = React.useState(null); // { type: "sale" | "return" | "numbers", bill? }
  const shown = useLastDefined(dialog ?? undefined);
  const close = (o) => !o && setDialog(null);
  const today = toISODate(new Date());
  const monday = toISODate(startOfWeek(new Date(), { weekStartsOn: 1 }));

  // links from the activity log can arrive while this page is already open
  const linkOpen = params.get("open");
  React.useEffect(() => { if (linkOpen) setOpenId(linkOpen); }, [linkOpen]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Parts sales</Heading>
          <Text tone="muted" className="mt-1">Spare parts sold at the counter.</Text>
        </div>
        <div className="flex flex-wrap gap-2">
          {canDo("settings") && <Button variant="outline" onClick={() => setDialog({ type: "numbers" })}><Hash aria-hidden="true" />Bill numbers</Button>}
          {can("parts_sell") && <Button disabled={!canDo("parts_sell")} onClick={() => setDialog({ type: "sale" })}><Plus aria-hidden="true" />New parts sale</Button>}
        </div>
      </div>

      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="today">Today</TabsTrigger>
          <TabsTrigger value="week">This week</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
          {manual && <TabsTrigger value="missing" count={missing.isLoading ? undefined : gaps.reduce((t, g) => t + g.missing, 0)}>Missing numbers</TabsTrigger>}
        </TabsList>
        <TabsContent value="today"><Bills range={{ from: today, to: today }} onOpen={setOpenId} empty="Nothing sold today yet." /></TabsContent>
        <TabsContent value="week"><Bills range={{ from: monday, to: today }} onOpen={setOpenId} empty="Nothing sold since Monday." /></TabsContent>
        <TabsContent value="all"><AllBills onOpen={setOpenId} /></TabsContent>
        {manual && <TabsContent value="missing"><MissingNumbers noun="bill" gaps={gaps} query={missing} /></TabsContent>}
      </Tabs>

      {/* the panel steps aside while a dialog is open */}
      <BillPanel billId={openId} open={Boolean(openId) && !dialog} onClose={() => setOpenId(null)} onReturn={(bill) => setDialog({ type: "return", bill })} />
      <NewSaleDialog open={dialog?.type === "sale"} onOpenChange={close} onSaved={setOpenId} />
      <ReturnDialog open={dialog?.type === "return"} onOpenChange={close} bill={shown?.bill} />
      <NumberingDialog
        open={dialog?.type === "numbers"} onOpenChange={close} manual={manual} noun="bill" per="bill" note="Workshop and parts bills share one series."
        save={(on) => change.mutateAsync((d) => d.setManualNumbers(on))} saving={change.isPending}
      />
    </div>
  );
}
