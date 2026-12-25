import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { subMonths } from "date-fns";
import { ClipboardList, Cog, PackageCheck, PackagePlus, Plus, RefreshCw } from "lucide-react";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { useCan } from "@/app/use-can";
import { CATEGORIES, formatQty, needsReorder } from "@/domain/parts";
import { useCatalogue } from "@/features/catalogue/queries";
import { formatDate, toISODate } from "@/lib/dates";
import { formatINR } from "@/lib/utils";
import { useLastDefined } from "@/lib/use-last-defined";
import { AdjustStockDialog, CancelReceiptDialog } from "./PartActionDialogs";
import { PartDialog } from "./PartDialog";
import { PriceDialog } from "./PriceDialog";
import { PartPanel, ReceiptPanel, StockBadge } from "./PartPanels";
import { ReceivePartsDialog } from "./ReceivePartsDialog";
import { ReorderDialog } from "./ReorderDialog";
import { usePartChange, usePartReceipts, useParts } from "./queries";

const right = { align: "right" };
const PART_COLUMNS = [
  {
    id: "part",
    accessorFn: (p) => `${p.name} ${p.partNo}`,
    header: "Part",
    meta: { variant: "strong" },
    cell: ({ row: { original: p } }) => (
      <span className="flex flex-col">
        <span>{p.name}</span>
        <span className="font-mono text-xs font-normal text-muted-foreground">{p.partNo}</span>
      </span>
    ),
  },
  { id: "category", accessorKey: "category", header: "Category", cell: ({ getValue }) => CATEGORIES[getValue()] },
  {
    // only a filter: a part that fits all models shows for every one
    id: "model",
    accessorFn: (p) => p.modelIds,
    header: "Fits",
    enableSorting: false,
    enableGlobalFilter: false,
    filterFn: (row, id, model) => !row.getValue(id).length || row.getValue(id).includes(model),
  },
  { accessorKey: "location", header: "Rack or bin", meta: { variant: "muted" }, cell: ({ getValue }) => getValue() ?? "—" },
  { accessorKey: "price", header: "Price", meta: right, cell: ({ getValue }) => formatINR(getValue()) },
  { accessorKey: "reorderLevel", header: "Reorder level", meta: right, cell: ({ getValue }) => getValue() ?? "—" },
  { accessorKey: "stock", header: "Stock", meta: right, cell: ({ row: { original: p } }) => <strong>{formatQty(p.stock, p.unit)}</strong> },
  { id: "status", accessorFn: (p) => p.stock, header: "Status", enableSorting: false, cell: ({ row }) => <StockBadge part={row.original} /> },
];

const RECEIPT_COLUMNS = [
  { accessorKey: "vendorName", header: "Vendor", meta: { variant: "strong" } },
  { accessorKey: "invoiceNo", header: "Invoice no.", meta: { variant: "mono" } },
  { accessorKey: "receivedOn", header: "Received", meta: { variant: "muted", sortKind: "date" }, cell: ({ getValue }) => formatDate(getValue()) },
  {
    id: "lines",
    accessorFn: (r) => r.lines.map((l) => `${l.name} ${l.partNo}`).join(" "),
    header: "Parts",
    enableSorting: false,
    cell: ({ row: { original: r } }) => (r.lines.length === 1 ? r.lines[0].name : `${r.lines[0]?.name} and ${r.lines.length - 1} more`),
  },
  { id: "status", accessorFn: (r) => (r.cancelledAt ? "cancelled" : "received"), header: "Status", cell: ({ getValue }) => (getValue() === "cancelled" ? <Badge variant="destructive">Cancelled</Badge> : <Badge variant="success">Received</Badge>) },
];

const Table = ({ children }) => <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">{children}</Card>;
const LoadError = ({ title, error, refetch, loading }) => (
  <Card className="p-4">
    <EmptyState title={title} description={error.message} action={<Button variant="outline" onClick={() => refetch()} loading={loading}><RefreshCw aria-hidden="true" />Try again</Button>} />
  </Card>
);

function Receipts({ onOpen }) {
  const [from, setFrom] = React.useState(() => subMonths(new Date(), 3));
  const [to, setTo] = React.useState(() => new Date());
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = usePartReceipts({ from: toISODate(from), to: toISODate(to) });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <DatePicker aria-label="From date" className="w-40" value={from} onChange={setFrom} maxDate={to ?? new Date()} />
        <span className="text-sm text-muted-foreground">to</span>
        <DatePicker aria-label="To date" className="w-40" value={to} onChange={setTo} minDate={from ?? undefined} maxDate={new Date()} />
      </div>
      {isError ? <LoadError title="Couldn't load the receipts" error={error} refetch={refetch} loading={isFetching} /> : (
        <Table>
          <DataTable
            columns={RECEIPT_COLUMNS} data={rows} loading={isLoading} getRowId={(r) => r.id} pageSize={20}
            searchPlaceholder="Vendor, invoice or part…" searchLabel="Search parts receipts"
            onRowClick={(r) => onOpen(r.id)} rowLabel={(r) => `Invoice ${r.invoiceNo} from ${r.vendorName}`}
            emptyState={{ icon: PackageCheck, title: "Nothing received in these dates", description: "Pick earlier dates to see older receipts." }}
          />
        </Table>
      )}
    </div>
  );
}

/** The dealership's spare parts: list, stock, receipts. Service receives and changes prices; Backoffice and Admin also keep the list. */
export default function PartsPage() {
  const { can, canDo } = useCan();
  const { data: parts = [], isLoading, isError, error, refetch, isFetching } = useParts();
  const { data: makers = [] } = useCatalogue();
  const change = usePartChange();
  const [params, setParams] = useSearchParams();
  const receipts = can("parts_receive");
  const manage = canDo("parts_manage");
  const tabs = ["all", "low", ...(receipts ? ["receipts"] : []), "hidden"];
  const tab = tabs.includes(params.get("tab")) ? params.get("tab") : "all";
  const [openId, setOpenId] = React.useState(params.get("open"));
  const [receiptId, setReceiptId] = React.useState(params.get("receipt"));
  const [dialog, setDialog] = React.useState(null); // { type: "add"|"edit"|"price"|"receive"|"reorder"|"adjust"|"hide"|"cancel", part?, receipt? }
  const shown = useLastDefined(dialog ?? undefined);
  const is = (type) => dialog?.type === type;
  const close = (o) => !o && setDialog(null);

  // links from the activity log can arrive while this page is already open
  const linkOpen = params.get("open");
  const linkReceipt = params.get("receipt");
  React.useEffect(() => { if (linkOpen) setOpenId(linkOpen); }, [linkOpen]);
  React.useEffect(() => { if (linkReceipt) setReceiptId(linkReceipt); }, [linkReceipt]);

  const lists = React.useMemo(() => {
    const active = parts.filter((p) => !p.hidden);
    return { all: active, low: active.filter(needsReorder), hidden: parts.filter((p) => p.hidden) };
  }, [parts]);
  const modelOptions = React.useMemo(() => makers.flatMap((m) => m.models.map((x) => ({ value: x.id, label: `${m.name} ${x.name}` }))), [makers]);

  async function setHidden(part, hidden) {
    try {
      await change.mutateAsync((d) => d.setHidden(part.id, hidden));
      toast.success(hidden ? `${part.name} hidden` : `${part.name} is back on the list`);
      setDialog(null);
    } catch (err) {
      toast.error(err.message);
    }
  }

  const EMPTY = {
    all: { icon: Cog, title: "No parts yet", description: manage ? "Add the parts you keep, with the stock you have now." : "Backoffice or your admin adds the parts list." },
    low: { icon: PackageCheck, title: "Nothing is low", description: "Parts at or below their reorder level show here." },
    hidden: { icon: Cog, title: "No hidden parts", description: "Parts you no longer sell can be hidden. Their history stays." },
  };
  const table = (key) => (
    <Table>
      <DataTable
        columns={PART_COLUMNS} data={lists[key]} loading={isLoading} getRowId={(p) => p.id} pageSize={20}
        searchPlaceholder="Part number or name…" searchLabel="Search parts"
        filters={[
          { columnId: "category", label: "Categories", options: Object.entries(CATEGORIES).map(([value, label]) => ({ value, label })) },
          { columnId: "model", label: "Models", options: modelOptions },
        ]}
        initialHidden={["model"]}
        onRowClick={(p) => setOpenId(p.id)} rowLabel={(p) => `${p.name}, ${p.partNo}`} emptyState={EMPTY[key]}
      />
    </Table>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Spare parts</Heading>
          <Text tone="muted" className="mt-1">
            {isLoading || isError ? "Your parts list and stock." : `${lists.all.length} parts · ${lists.low.length} low on stock`}
          </Text>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === "low" && receipts && lists.low.length > 0 && (
            <Button variant="outline" onClick={() => setDialog({ type: "reorder" })}><ClipboardList aria-hidden="true" />Reorder list</Button>
          )}
          {receipts && (
            <Button variant={manage ? "outline" : "default"} disabled={!canDo("parts_receive")} onClick={() => setDialog({ type: "receive" })}><PackagePlus aria-hidden="true" />Receive parts</Button>
          )}
          {can("parts_manage") && <Button disabled={!manage} onClick={() => setDialog({ type: "add" })}><Plus aria-hidden="true" />Add part</Button>}
        </div>
      </div>

      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="all" count={isLoading ? undefined : lists.all.length}>All parts</TabsTrigger>
          <TabsTrigger value="low" count={isLoading ? undefined : lists.low.length}>Low stock</TabsTrigger>
          {receipts && <TabsTrigger value="receipts">Receipts</TabsTrigger>}
          <TabsTrigger value="hidden" count={isLoading ? undefined : lists.hidden.length}>Hidden</TabsTrigger>
        </TabsList>
        {["all", "low", "hidden"].map((key) => (
          <TabsContent key={key} value={key}>
            {tab === key && (isError ? <LoadError title="Couldn't load the parts" error={error} refetch={refetch} loading={isFetching} /> : table(key))}
          </TabsContent>
        ))}
        {receipts && <TabsContent value="receipts">{tab === "receipts" && <Receipts onOpen={setReceiptId} />}</TabsContent>}
      </Tabs>

      {/* the panels step aside while a dialog is open */}
      <PartPanel
        part={parts.find((p) => p.id === openId)} open={parts.some((p) => p.id === openId) && !dialog} onClose={() => setOpenId(null)}
        onEdit={(part) => setDialog({ type: "edit", part })} onPrice={(part) => setDialog({ type: "price", part })} onAdjust={(part) => setDialog({ type: "adjust", part })}
        onHide={(part) => setDialog({ type: "hide", part })} onShow={(part) => setHidden(part, false)}
      />
      {receipts && <ReceiptPanel receiptId={receiptId} open={Boolean(receiptId) && !dialog} onClose={() => setReceiptId(null)} onCancel={(receipt) => setDialog({ type: "cancel", receipt })} />}

      <PartDialog open={is("add") || is("edit")} onOpenChange={close} part={shown?.type === "edit" ? shown.part : null} />
      <PriceDialog open={is("price")} onOpenChange={close} part={parts.find((p) => p.id === shown?.part?.id)} />
      <ReceivePartsDialog open={is("receive")} onOpenChange={close} />
      <ReorderDialog open={is("reorder")} onOpenChange={close} parts={lists.low} />
      <AdjustStockDialog open={is("adjust")} onOpenChange={close} part={shown?.part} />
      <CancelReceiptDialog open={is("cancel")} onOpenChange={close} receipt={shown?.receipt} />
      <ConfirmDialog
        open={is("hide")} onOpenChange={close} destructive title={`Hide ${shown?.part?.name}?`}
        description={`It can't be received or sold while hidden. Its history stays, and you can show it again later.${shown?.part?.stock > 0 ? ` There are still ${formatQty(shown.part.stock, shown.part.unit)} in stock.` : ""}`}
        confirmLabel="Hide part" cancelLabel="Keep it" loading={change.isPending} onConfirm={() => setHidden(dialog.part, true)}
      />
    </div>
  );
}
