import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { RefreshCw, ClipboardCheck, PackageCheck, FileText, BadgeCheck } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Heading, Text, Mono } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { STATUS_LABELS, statusLabel } from "@/domain/statuses";
import { formatDate } from "@/lib/dates";
import { useVehicles } from "@/features/stock/queries";
import { useRetails } from "@/features/retail/queries";
import { SalePanel } from "@/features/retail/SalePanel";
import { useBookings, matchingStock } from "./queries";
import { BookingPanel } from "./BookingPanel";
import { formatMobile } from "@/lib/utils";

const TABS = [
  { value: "needs_vehicle", label: "Needs vehicle" },
  { value: "vehicle_blocked", label: "Vehicle booked" },
  { value: "retailed", label: "Retailed" },
  { value: "paperwork", label: "Paperwork pending" },
  { value: "all", label: "All bookings" },
];

// Once retailed, a booking lives on as a sale (the Retailed tab), not in the booking lists.
const SOLD = new Set(["retailed", "returned"]);
const BOOKING_STATUS_OPTIONS = Object.entries(STATUS_LABELS.booking)
  .filter(([v]) => !SOLD.has(v))
  .map(([v, l]) => ({ value: v, label: l }));
// A sale's state for the Retailed tab: returned, or where its paperwork stands.
const saleState = (r) => (r.status === "returned" ? "returned" : r.paperworkStatus);
const SALE_STATE_OPTIONS = [
  ...Object.entries(STATUS_LABELS.paperwork).map(([v, l]) => ({ value: v, label: l })),
  { value: "returned", label: "Returned by customer" },
];

const PAPERWORK_ORDER = { insurance_pending: 0, registration_pending: 1 };

export default function BookingsPage() {
  const { profile } = useAuth();
  const isAdmin = profile.role === "admin";
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = useBookings();
  const { data: vehicles = [] } = useVehicles();
  const [params, setParams] = useSearchParams();
  const openId = params.get("open");
  const saleId = params.get("sale");
  const setOpenId = (id) => setParams(id ? { open: id } : {}, { replace: !id });
  const setSaleId = (id) => setParams(id ? { sale: id } : {}, { replace: !id });
  const { data: sales = [], isLoading: salesLoading } = useRetails();
  const pendingPaperwork = React.useMemo(
    () =>
      sales
        .filter((r) => r.status === "active" && r.paperworkStatus !== "complete")
        .sort((a, b) => PAPERWORK_ORDER[a.paperworkStatus] - PAPERWORK_ORDER[b.paperworkStatus] || a.retailDate.localeCompare(b.retailDate)),
    [sales]
  );
  const [tab, setTab] = React.useState(() => (TABS.some((t) => t.value === params.get("tab")) ? params.get("tab") : "needs_vehicle"));

  // how many matching bikes are in stock for each waiting booking
  const withStock = React.useMemo(
    () => rows.map((b) => ({ ...b, available: b.status === "needs_vehicle" ? matchingStock(vehicles, b.variantId, b.colour).length : 0 })),
    [rows, vehicles]
  );
  const openBookings = React.useMemo(() => withStock.filter((b) => !SOLD.has(b.status)), [withStock]);
  const count = (s) => withStock.filter((b) => b.status === s).length;
  const soldCount = sales.filter((r) => r.status === "active").length;

  const columns = React.useMemo(
    () => [
      {
        id: "customer",
        accessorFn: (b) => `${b.customerName} ${b.customerMobile}`,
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
        id: "vehicle",
        accessorFn: (b) => `${b.modelName} ${b.variantName} ${b.colour}`,
        header: "Booked",
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{row.original.modelName} · {row.original.variantName}</span>
            <span className="text-xs text-muted-foreground">{row.original.colour}</span>
          </span>
        ),
      },
      {
        id: "chassis",
        accessorFn: (b) => b.chassisNo ?? "",
        header: "Vehicle",
        cell: ({ row }) =>
          row.original.chassisNo ? (
            <Mono className="text-muted-foreground">{row.original.chassisNo}</Mono>
          ) : row.original.available ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-success-foreground">
              <PackageCheck aria-hidden="true" className="size-3.5" /> Vehicle available
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Waiting</span>
          ),
      },
      ...(isAdmin ? [{ accessorKey: "ownerName", header: "Executive", meta: { variant: "muted" } }] : []),
      { accessorKey: "bookedOn", header: "Booked on", meta: { variant: "muted" }, cell: ({ getValue }) => formatDate(getValue()) },
      {
        accessorKey: "expectedDeliveryOn",
        header: "Delivery",
        meta: { variant: "muted" },
        sortUndefined: "last",
        cell: ({ getValue }) => formatDate(getValue()) || "—",
      },
      { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge type="booking" status={getValue()} /> },
    ],
    [isAdmin]
  );

  const paperworkColumns = React.useMemo(
    () => [
      {
        id: "customer",
        accessorFn: (r) => `${r.customerName} ${r.customerMobile}`,
        header: "Customer",
        meta: { variant: "strong" },
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{row.original.customerName}</span>
            <span className="text-xs font-normal text-muted-foreground">{formatMobile(row.original.customerMobile)}</span>
          </span>
        ),
      },
      { id: "vehicle", accessorFn: (r) => `${r.modelName} ${r.variantName} ${r.colour}`, header: "Vehicle" },
      { accessorKey: "chassisNo", header: "Chassis no.", meta: { variant: "mono" } },
      ...(isAdmin ? [{ accessorKey: "ownerName", header: "Executive", meta: { variant: "muted" } }] : []),
      { accessorKey: "retailDate", header: "Retailed", meta: { variant: "muted" }, cell: ({ getValue }) => formatDate(getValue()) },
      { accessorKey: "paperworkStatus", header: "Waiting for", meta: { mobile: "badge" }, cell: ({ getValue }) => <StatusBadge type="paperwork" status={getValue()} /> },
    ],
    [isAdmin]
  );

  const salesColumns = React.useMemo(
    () => [
      paperworkColumns[0],
      paperworkColumns[1],
      paperworkColumns[2],
      { accessorKey: "invoiceNo", header: "Invoice no.", meta: { variant: "mono" } },
      ...(isAdmin ? [{ accessorKey: "ownerName", header: "Executive", meta: { variant: "muted" } }] : []),
      { accessorKey: "retailDate", header: "Retailed", meta: { variant: "muted" }, cell: ({ getValue }) => formatDate(getValue()) },
      {
        id: "payment",
        accessorFn: (r) => (r.paymentMethod === "finance" ? `Finance · ${r.financierName}` : "Cash"),
        header: "Payment",
        meta: { variant: "muted" },
      },
      {
        id: "state",
        accessorFn: saleState,
        header: "Status",
        meta: { mobile: "badge" },
        cell: ({ row }) =>
          row.original.status === "returned" ? (
            <StatusBadge type="sale" status="returned" />
          ) : (
            <StatusBadge type="paperwork" status={row.original.paperworkStatus} />
          ),
      },
    ],
    [isAdmin, paperworkColumns]
  );

  const ownerOptions = [...new Set(rows.map((b) => b.ownerName))].sort().map((n) => ({ value: n, label: n }));
  const saleOwnerOptions = [...new Set(sales.map((r) => r.ownerName))].sort().map((n) => ({ value: n, label: n }));
  const tableFor = (value) => {
    if (value === "retailed") {
      return (
        <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
          <DataTable
            columns={salesColumns}
            data={sales}
            loading={salesLoading}
            getRowId={(r) => r.id}
            searchPlaceholder="Name, mobile, chassis or invoice…"
            searchLabel="Search sales"
            filters={[
              { columnId: "state", label: "Statuses", options: SALE_STATE_OPTIONS },
              ...(isAdmin ? [{ columnId: "ownerName", label: "Executives", options: saleOwnerOptions }] : []),
            ]}
            pageSize={20}
            onRowClick={(r) => setSaleId(r.id)}
            rowLabel={(r) => `${r.customerName}, ${r.chassisNo}, invoice ${r.invoiceNo}`}
            emptyState={{ icon: BadgeCheck, title: "No bikes retailed yet", description: "Retail a booking that has a vehicle booked. It moves here." }}
          />
        </Card>
      );
    }
    if (value === "paperwork") {
      return (
        <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
          <DataTable
            columns={paperworkColumns}
            data={pendingPaperwork}
            loading={salesLoading}
            getRowId={(r) => r.id}
            searchPlaceholder="Name, mobile or chassis…"
            searchLabel="Search paperwork"
            filters={[{ columnId: "paperworkStatus", label: "Steps", options: [{ value: "insurance_pending", label: "Insurance pending" }, { value: "registration_pending", label: "Registration pending" }] }]}
            pageSize={20}
            onRowClick={(r) => setSaleId(r.id)}
            rowLabel={(r) => `${r.customerName}, ${r.chassisNo}, ${statusLabel("paperwork", r.paperworkStatus)}`}
            emptyState={{ icon: FileText, title: "All paperwork is done", description: "Retailed bikes waiting for insurance or registration show here." }}
          />
        </Card>
      );
    }
    const data = value === "all" ? openBookings : withStock.filter((b) => b.status === value);
    return (
      <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
        <DataTable
          columns={columns}
          data={data}
          loading={isLoading}
          getRowId={(b) => b.id}
          searchPlaceholder="Name, mobile, model or chassis…"
          searchLabel="Search bookings"
          filters={[
            ...(value === "all" ? [{ columnId: "status", label: "Statuses", options: BOOKING_STATUS_OPTIONS }] : []),
            ...(isAdmin ? [{ columnId: "ownerName", label: "Executives", options: ownerOptions }] : []),
          ]}
          pageSize={20}
          onRowClick={(b) => setOpenId(b.id)}
          rowLabel={(b) => `${b.customerName}, ${b.modelName} ${b.variantName} ${b.colour}, ${statusLabel("booking", b.status)}`}
          emptyState={{
            icon: ClipboardCheck,
            title: value === "needs_vehicle" ? "No bookings waiting for a vehicle" : value === "vehicle_blocked" ? "No vehicles booked" : "No bookings yet",
            description: "Book from an open enquiry, in Enquiries.",
          }}
        />
      </Card>
    );
  };

  const tabCount = (value) => {
    if (value === "retailed") return salesLoading ? undefined : sales.length;
    if (value === "paperwork") return salesLoading ? undefined : pendingPaperwork.length;
    if (isLoading) return undefined;
    return value === "all" ? openBookings.length : count(value);
  };

  const availableFor = withStock.find((b) => b.id === openId)?.available ?? 0;
  const ready = withStock.filter((b) => b.available > 0).length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level={1}>Bookings</Heading>
        <Text tone="muted" className="mt-1">
          {isLoading || isError
            ? "Bookings, booked vehicles and retail."
            : `${count("needs_vehicle")} waiting for a vehicle${ready ? ` (${ready} can be blocked now)` : ""} · ${count("vehicle_blocked")} with a vehicle booked · ${soldCount} retailed · ${pendingPaperwork.length} paperwork pending`}
        </Text>
      </div>

      {isError ? (
        <Card className="p-4">
          <EmptyState
            title="Couldn't load the bookings"
            description={error.message}
            action={<Button variant="outline" onClick={() => refetch()} loading={isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        </Card>
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            {TABS.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                count={tabCount(t.value)}
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map((t) => (
            <TabsContent key={t.value} value={t.value}>{tab === t.value && tableFor(t.value)}</TabsContent>
          ))}
        </Tabs>
      )}

      <BookingPanel
        bookingId={openId}
        onClose={() => setOpenId(null)}
        bookings={withStock}
        available={availableFor}
        sales={sales}
        onOpenSale={setSaleId}
      />
      <SalePanel saleId={saleId} onClose={() => setSaleId(null)} sales={sales} />
    </div>
  );
}
