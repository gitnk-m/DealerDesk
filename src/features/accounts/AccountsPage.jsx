import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { startOfMonth } from "date-fns";
import { Hash, RefreshCw, Wallet, Undo2, ReceiptText } from "lucide-react";
import { useCan } from "@/app/use-can";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { METHODS, PARTIES } from "@/domain/money";
import { formatDate, toISODate } from "@/lib/dates";
import { formatINR, formatMobile } from "@/lib/utils";
import { useBookings } from "@/features/bookings/queries";
import { BookingPanel } from "@/features/bookings/BookingPanel";
import { useRetails } from "@/features/retail/queries";
import { SalePanel } from "@/features/retail/SalePanel";
import { paymentName } from "./MoneyDialogs";
import { ReceiptNumbersDialog } from "./ReceiptNumbersDialog";
import { useManualNumbers, useMissingNumbers, useOpenBalances, usePaymentList } from "./queries";

const TABS = ["balance", "refund", "receipts", "missing"];
const total = (rows, ...keys) => rows.reduce((sum, r) => sum + keys.reduce((s, k) => s + r[k], 0), 0);
const money = ({ getValue }) => (getValue() ? formatINR(getValue()) : <span className="text-muted-foreground">—</span>);
const right = { align: "right" };

const customer = {
  id: "customer",
  accessorFn: (r) => `${r.customerName} ${r.customerMobile}`,
  header: "Customer",
  meta: { variant: "strong" },
  cell: ({ row: { original: r } }) => (
    <span className="flex flex-col">
      <span>{r.customerName}</span>
      <span className="text-xs font-normal text-muted-foreground">{formatMobile(r.customerMobile)}</span>
    </span>
  ),
};
const bike = { id: "bike", accessorFn: (r) => `${r.modelName} ${r.variantName}`, header: "Bike" };
const refundReason = (r) => (r.bookingStatus === "cancelled" ? "Booking cancelled" : r.bookingStatus === "returned" ? "Bike returned" : "Paid above the price");

const DUE_COLUMNS = [
  customer,
  bike,
  { accessorKey: "invoiceNo", header: "Invoice no.", meta: { variant: "mono" } },
  { accessorKey: "retailDate", header: "Retailed", meta: { variant: "muted", sortKind: "date" }, cell: ({ getValue }) => formatDate(getValue()) },
  { accessorKey: "customerDue", header: "From customer", meta: right, cell: money },
  {
    accessorKey: "financierDue",
    header: "From financier",
    meta: right,
    cell: ({ row: { original: r } }) =>
      r.financierDue ? (
        <span className="flex flex-col">
          <span>{formatINR(r.financierDue)}</span>
          <span className="text-xs text-muted-foreground">{r.financierName}</span>
        </span>
      ) : <span className="text-muted-foreground">—</span>,
  },
];

const REFUND_COLUMNS = [
  customer,
  bike,
  { id: "reason", accessorFn: refundReason, header: "Why" },
  {
    id: "since",
    accessorFn: (r) => r.returnedOn ?? r.cancelledAt?.slice(0, 10) ?? "",
    header: "Since",
    meta: { variant: "muted", sortKind: "date" },
    cell: ({ row: { original: r } }) => formatDate(r.returnedOn ?? (r.cancelledAt ? new Date(r.cancelledAt) : null)) || "—",
  },
  { accessorKey: "customerRefund", header: "To customer", meta: right, cell: money },
  { accessorKey: "financierRefund", header: "To financier", meta: right, cell: money },
];

const ENTRY_STATUS = {
  receipt: { label: "Received", tone: "success" },
  refund: { label: "Paid back", tone: "info" },
  kept: { label: "Kept", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "destructive" },
};
const receiptColumns = (manual) => [
  customer,
  // the app's own numbers are not worth a column; typed ones are checked against the receipt book
  ...(manual ? [{ id: "number", accessorFn: (p) => (p.manual ? p.number : ""), header: "Receipt no.", meta: { variant: "mono", sortKind: "number" }, cell: ({ getValue }) => getValue() || "—" }] : []),
  { accessorKey: "paidOn", header: "Date", meta: { variant: "muted", sortKind: "date" }, cell: ({ getValue }) => formatDate(getValue()) },
  { id: "party", accessorFn: (p) => PARTIES[p.party], header: "Customer or financier", meta: { variant: "muted", mobileLabel: "From or to" } },
  { id: "method", accessorKey: "method", header: "Paid by", cell: ({ getValue }) => METHODS[getValue()] ?? "—" },
  {
    accessorKey: "amount",
    header: "Amount",
    meta: right,
    cell: ({ row: { original: p } }) => (
      <span className={p.cancelledAt ? "text-muted-foreground line-through" : "font-semibold"}>{p.kind === "receipt" ? "" : "− "}{formatINR(p.amount)}</span>
    ),
  },
  {
    id: "status",
    accessorFn: (p) => (p.cancelledAt ? "cancelled" : p.kind),
    header: "Status",
    cell: ({ getValue }) => {
      const st = ENTRY_STATUS[getValue()];
      return <Badge variant={st.tone}>{st.label}</Badge>;
    },
  },
];

const MISSING_COLUMNS = [
  { accessorKey: "firstNo", header: "Missing no.", meta: { variant: "strong", sortKind: "number" }, cell: ({ row: { original: g } }) => (g.missing === 1 ? g.firstNo : `${g.firstNo} to ${g.lastNo}`) },
  { accessorKey: "missing", header: "How many", meta: right },
  { accessorKey: "afterOn", header: "Receipt before", meta: { variant: "muted", sortKind: "date" }, cell: ({ row: { original: g } }) => `No. ${g.firstNo - 1}, ${formatDate(g.afterOn)}` },
  { accessorKey: "beforeOn", header: "Receipt after", meta: { variant: "muted", sortKind: "date" }, cell: ({ row: { original: g } }) => `No. ${g.lastNo + 1}, ${formatDate(g.beforeOn)}` },
];

/** Date range, totals and every receipt, refund and kept amount in it. */
function Receipts({ onOpen, manual }) {
  const columns = React.useMemo(() => receiptColumns(manual), [manual]);
  const [from, setFrom] = React.useState(() => startOfMonth(new Date()));
  const [to, setTo] = React.useState(() => new Date());
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = usePaymentList({ from: toISODate(from), to: toISODate(to) });
  const live = rows.filter((p) => !p.cancelledAt);
  const sum = (kind) => total(live.filter((p) => p.kind === kind), "amount");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <DatePicker aria-label="From date" className="w-40" value={from} onChange={setFrom} maxDate={to ?? new Date()} />
          <span className="text-sm text-muted-foreground">to</span>
          <DatePicker aria-label="To date" className="w-40" value={to} onChange={setTo} minDate={from ?? undefined} maxDate={new Date()} />
        </div>
        {!isLoading && !isError && (
          <Text variant="small"><strong>{formatINR(sum("receipt"))}</strong> received · <strong>{formatINR(sum("refund"))}</strong> paid back</Text>
        )}
      </div>
      {isError ? (
        <LoadError title="Couldn't load the receipts" error={error} refetch={refetch} loading={isFetching} />
      ) : (
        <Table>
          <DataTable
            columns={columns}
            data={rows}
            loading={isLoading}
            getRowId={(p) => p.id}
            searchPlaceholder={manual ? "Name, mobile or receipt no.…" : "Name or mobile…"}
            searchLabel="Search receipts"
            filters={[
              { columnId: "status", label: "Statuses", options: Object.entries(ENTRY_STATUS).map(([value, { label }]) => ({ value, label })) },
              { columnId: "method", label: "Methods", options: Object.entries(METHODS).map(([value, label]) => ({ value, label })) },
            ]}
            pageSize={20}
            onRowClick={onOpen}
            rowLabel={(p) => `${paymentName(p)}, ${p.customerName}, ${formatINR(p.amount)}`}
            emptyState={{ icon: ReceiptText, title: "Nothing in these dates", description: "Pick earlier dates to see older receipts." }}
          />
        </Table>
      )}
    </div>
  );
}

const Table = ({ children }) => <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">{children}</Card>;
const LoadError = ({ title, error, refetch, loading }) => (
  <Card className="p-4">
    <EmptyState title={title} description={error.message} action={<Button variant="outline" onClick={() => refetch()} loading={loading}><RefreshCw aria-hidden="true" />Try again</Button>} />
  </Card>
);

/** Backoffice and Admin: who still owes money, who must be paid back, and every receipt. */
export default function AccountsPage() {
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = useOpenBalances();
  const { data: bookings = [] } = useBookings();
  const { data: sales = [] } = useRetails();
  const [params, setParams] = useSearchParams();
  const { canDo } = useCan();
  const { data: manual = false } = useManualNumbers();
  const { data: gaps = [], ...missing } = useMissingNumbers(manual);
  const [choosing, setChoosing] = React.useState(false);
  const wanted = TABS.includes(params.get("tab")) ? params.get("tab") : "balance";
  const tab = wanted === "missing" && !manual ? "balance" : wanted;
  const [open, setOpen] = React.useState(null); // { sale } | { booking }

  const due = React.useMemo(() => rows.filter((r) => r.customerDue + r.financierDue > 0).sort((a, b) => a.retailDate.localeCompare(b.retailDate)), [rows]);
  const refunds = React.useMemo(() => rows.filter((r) => r.customerRefund + r.financierRefund > 0), [rows]);
  const openRow = (r) => setOpen(r.retailId ? { sale: r.retailId } : { booking: r.bookingId });

  const table = (columns, data, emptyState, searchLabel) =>
    isError ? (
      <LoadError title="Couldn't load the balances" error={error} refetch={refetch} loading={isFetching} />
    ) : (
      <Table>
        <DataTable
          columns={columns}
          data={data}
          loading={isLoading}
          getRowId={(r) => r.bookingId}
          searchPlaceholder="Name, mobile or bike…"
          searchLabel={searchLabel}
          pageSize={20}
          onRowClick={openRow}
          rowLabel={(r) => `${r.customerName}, ${r.modelName}`}
          emptyState={emptyState}
        />
      </Table>
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Accounts</Heading>
          <Text tone="muted" className="mt-1">
            {isLoading || isError
              ? "Balances, refunds and receipts of bike sales."
              : `${formatINR(total(due, "customerDue", "financierDue"))} balance due · ${formatINR(total(refunds, "customerRefund", "financierRefund"))} to be paid back`}
          </Text>
        </div>
        {canDo("settings") && <Button variant="outline" onClick={() => setChoosing(true)}><Hash aria-hidden="true" />Receipt numbers</Button>}
      </div>
      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="balance" count={isLoading ? undefined : due.length}>Balance due</TabsTrigger>
          <TabsTrigger value="refund" count={isLoading ? undefined : refunds.length}>Refund pending</TabsTrigger>
          <TabsTrigger value="receipts">Receipts</TabsTrigger>
          {manual && <TabsTrigger value="missing" count={missing.isLoading ? undefined : total(gaps, "missing")}>Missing numbers</TabsTrigger>}
        </TabsList>
        <TabsContent value="balance">
          {table(DUE_COLUMNS, due, { icon: Wallet, title: "No balance due", description: "Sales with money still to come show here." }, "Search balances")}
        </TabsContent>
        <TabsContent value="refund">
          {table(REFUND_COLUMNS, refunds, { icon: Undo2, title: "No refunds pending", description: "Advances of cancelled bookings and money for returned bikes show here." }, "Search refunds")}
        </TabsContent>
        <TabsContent value="receipts">{tab === "receipts" && <Receipts onOpen={openRow} manual={manual} />}</TabsContent>
        {manual && (
          <TabsContent value="missing">
            {missing.isError ? (
              <LoadError title="Couldn't load the missing numbers" error={missing.error} refetch={missing.refetch} loading={missing.isFetching} />
            ) : (
              <div className="flex flex-col gap-4">
                <Text variant="small" tone="muted">Receipt numbers nobody has typed in, between the first and the last one entered. Check them with your team.</Text>
                <Table>
                  <DataTable
                    columns={MISSING_COLUMNS} data={gaps} loading={missing.isLoading} getRowId={(g) => String(g.firstNo)} searchable={false} pageSize={20}
                    emptyState={{ icon: Hash, title: "No missing numbers", description: "Every receipt number so far has been entered." }}
                  />
                </Table>
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>
      <ReceiptNumbersDialog open={choosing} onOpenChange={setChoosing} manual={manual} />

      <SalePanel saleId={open?.sale ?? null} onClose={() => setOpen(null)} sales={sales} />
      <BookingPanel bookingId={open?.booking ?? null} onClose={() => setOpen(null)} bookings={bookings} available={0} sales={sales} onOpenSale={(id) => setOpen({ sale: id })} />
    </div>
  );
}
