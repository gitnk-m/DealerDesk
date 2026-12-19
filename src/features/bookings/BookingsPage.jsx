import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { RefreshCw, ClipboardCheck, PackageCheck } from "lucide-react";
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
import { useBookings, matchingStock } from "./queries";
import { BookingPanel } from "./BookingPanel";

const TABS = [
  { value: "needs_vehicle", label: "Needs vehicle" },
  { value: "vehicle_blocked", label: "Vehicle blocked" },
  { value: "all", label: "All bookings" },
];

export default function BookingsPage() {
  const { profile } = useAuth();
  const isAdmin = profile.role === "admin";
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = useBookings();
  const { data: vehicles = [] } = useVehicles();
  const [params, setParams] = useSearchParams();
  const openId = params.get("open");
  const setOpenId = (id) => setParams(id ? { open: id } : {}, { replace: !id });
  const [tab, setTab] = React.useState("needs_vehicle");

  // how many matching bikes are in stock for each waiting booking
  const withStock = React.useMemo(
    () => rows.map((b) => ({ ...b, available: b.status === "needs_vehicle" ? matchingStock(vehicles, b.variantId, b.colour).length : 0 })),
    [rows, vehicles]
  );
  const count = (s) => withStock.filter((b) => b.status === s).length;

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
            <span className="text-xs font-normal text-muted-foreground">+91 {row.original.customerMobile}</span>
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

  const ownerOptions = [...new Set(rows.map((b) => b.ownerName))].sort().map((n) => ({ value: n, label: n }));
  const tableFor = (value) => {
    const data = value === "all" ? withStock : withStock.filter((b) => b.status === value);
    return (
      <Card className="p-4">
        <DataTable
          columns={columns}
          data={data}
          loading={isLoading}
          getRowId={(b) => b.id}
          searchPlaceholder="Name, mobile, model or chassis…"
          searchLabel="Search bookings"
          filters={[
            ...(value === "all" ? [{ columnId: "status", label: "Statuses", options: Object.entries(STATUS_LABELS.booking).map(([v, l]) => ({ value: v, label: l })) }] : []),
            ...(isAdmin ? [{ columnId: "ownerName", label: "Executives", options: ownerOptions }] : []),
          ]}
          pageSize={20}
          onRowClick={(b) => setOpenId(b.id)}
          rowLabel={(b) => `${b.customerName}, ${b.modelName} ${b.variantName} ${b.colour}, ${statusLabel("booking", b.status)}`}
          emptyState={{
            icon: ClipboardCheck,
            title: value === "needs_vehicle" ? "No bookings waiting for a vehicle" : value === "vehicle_blocked" ? "No vehicles blocked" : "No bookings yet",
            description: "Book from an open enquiry, in Enquiries.",
          }}
        />
      </Card>
    );
  };

  const availableFor = withStock.find((b) => b.id === openId)?.available ?? 0;
  const ready = withStock.filter((b) => b.available > 0).length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level={1}>Bookings</Heading>
        <Text tone="muted" className="mt-1">
          {isLoading || isError
            ? "Bookings, blocked vehicles and retail."
            : `${count("needs_vehicle")} waiting for a vehicle${ready ? ` (${ready} can be blocked now)` : ""} · ${count("vehicle_blocked")} with a vehicle blocked`}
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
              <TabsTrigger key={t.value} value={t.value} count={isLoading ? undefined : t.value === "all" ? rows.length : count(t.value)}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map((t) => (
            <TabsContent key={t.value} value={t.value}>{tab === t.value && tableFor(t.value)}</TabsContent>
          ))}
        </Tabs>
      )}

      <BookingPanel bookingId={openId} onClose={() => setOpenId(null)} bookings={withStock} available={availableFor} />
    </div>
  );
}
