import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, RefreshCw, Bike } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { STATUS_LABELS } from "@/domain/statuses";
import { formatDate } from "@/lib/dates";
import { useLastDefined } from "@/lib/use-last-defined";
import { useVehicles } from "./queries";
import { ReceiveVehiclesDialog } from "./ReceiveVehiclesDialog";
import { VehicleSheet } from "./VehicleSheet";
import { EditVehicleDialog } from "./EditVehicleDialog";
import { ReturnVehicleDialog } from "./ReturnVehicleDialog";

const STATUS_ORDER = { in_stock: 0, blocked: 1, retailed: 2, returned_to_vendor: 3 };
const uniqueOptions = (rows, key) =>
  [...new Set(rows.map((r) => r[key]).filter(Boolean))].sort().map((v) => ({ value: v, label: v }));

function summary(rows) {
  const count = (s) => rows.filter((v) => v.status === s).length;
  const parts = [`${count("in_stock")} in stock`, `${count("blocked")} blocked`];
  const sold = count("retailed");
  if (sold) parts.push(`${sold} retailed`);
  return parts.join(" · ");
}

export default function StockPage() {
  const { profile, access } = useAuth();
  const canEdit = profile.role === "admin" && access === "full";
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = useVehicles();
  const [receiving, setReceiving] = React.useState(false);
  // ?open=<id> (e.g. from the activity log) opens that record on arrival
  const [params] = useSearchParams();
  const [openId, setOpenId] = React.useState(() => params.get("open"));
  const [action, setAction] = React.useState(null); // "edit" | "return" | "remove"

  // keep the shown vehicle fresh after changes; keep the last one while panels close
  const current = rows.find((v) => v.id === openId);
  const shown = useLastDefined(current);
  const shownAction = useLastDefined(action ?? undefined);

  const sorted = React.useMemo(
    () => [...rows].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]),
    [rows]
  );

  const columns = React.useMemo(
    () => [
      {
        id: "vehicle",
        accessorFn: (v) => `${v.manufacturerName} ${v.modelName} ${v.variantName}`,
        header: "Vehicle",
        meta: { variant: "strong" },
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{row.original.manufacturerName} {row.original.modelName}</span>
            <span className="text-xs font-normal text-muted-foreground">{row.original.variantName}</span>
            {row.original.returnedByCustomer && row.original.status === "in_stock" && (
              <span className="text-xs font-semibold text-brand-orange-deep">Returned by customer</span>
            )}
          </span>
        ),
      },
      { accessorKey: "manufacturerName", header: "Manufacturer" },
      { accessorKey: "colour", header: "Colour" },
      { accessorKey: "chassisNo", header: "Chassis no.", meta: { variant: "mono" } },
      { accessorKey: "engineNo", header: "Engine no.", meta: { variant: "mono" } },
      { accessorKey: "vendorName", header: "Vendor", meta: { variant: "muted" } },
      {
        accessorKey: "receivedOn",
        header: "Received",
        meta: { variant: "muted" },
        cell: ({ getValue }) => formatDate(getValue()),
      },
      {
        accessorKey: "status",
        header: "Status",
        sortingFn: (a, b) => STATUS_ORDER[a.original.status] - STATUS_ORDER[b.original.status],
        cell: ({ getValue }) => <StatusBadge type="vehicle" status={getValue()} />,
      },
    ],
    []
  );

  const filters = [
    { columnId: "status", label: "Statuses", options: Object.entries(STATUS_LABELS.vehicle).map(([value, label]) => ({ value, label })) },
    { columnId: "manufacturerName", label: "Manufacturers", options: uniqueOptions(rows, "manufacturerName") },
    { columnId: "vendorName", label: "Vendors", options: uniqueOptions(rows, "vendorName") },
  ];

  const closeAction = (o) => !o && setAction(null);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Vehicle stock</Heading>
          <Text tone="muted" className="mt-1">
            {isLoading || isError ? "Every vehicle in the showroom, with its status." : summary(rows)}
          </Text>
        </div>
        {profile.role === "admin" && (
          <Button onClick={() => setReceiving(true)} disabled={!canEdit}>
            <Plus aria-hidden="true" />
            Receive vehicles
          </Button>
        )}
      </div>

      <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
        {isError ? (
          <EmptyState
            title="Couldn't load the stock"
            description={error.message}
            action={
              <Button variant="outline" onClick={() => refetch()} loading={isFetching}>
                <RefreshCw aria-hidden="true" />
                Try again
              </Button>
            }
          />
        ) : (
          <DataTable
            columns={columns}
            data={sorted}
            loading={isLoading}
            getRowId={(v) => v.id}
            initialHidden={["manufacturerName", "engineNo"]}
            searchPlaceholder="Model, colour, chassis or engine no.…"
            searchLabel="Search stock"
            filters={filters}
            pageSize={20}
            onRowClick={(v) => setOpenId(v.id)}
            rowLabel={(v) => `${v.manufacturerName} ${v.modelName} ${v.variantName}, ${v.colour}, chassis ${v.chassisNo}`}
            emptyState={{
              icon: Bike,
              title: "No vehicles yet",
              description: profile.role === "admin" ? "Use Receive vehicles when a delivery arrives from a vendor." : "Your admin adds vehicles when a delivery arrives.",
            }}
          />
        )}
      </Card>

      <ReceiveVehiclesDialog open={receiving} onOpenChange={setReceiving} vehicles={rows} />
      <VehicleSheet
        open={Boolean(current) && !action}
        onOpenChange={(o) => !o && setOpenId(null)}
        vehicle={shown}
        canEdit={canEdit}
        showOwner={profile.role === "admin"}
        onEdit={() => setAction("edit")}
        onReturn={() => setAction("return")}
        onRemove={() => setAction("remove")}
      />
      <EditVehicleDialog open={action === "edit"} onOpenChange={closeAction} vehicle={shown} vehicles={rows} />
      <ReturnVehicleDialog
        open={action === "return" || action === "remove"}
        onOpenChange={closeAction}
        vehicle={shown}
        mode={shownAction === "remove" ? "remove" : "return"}
      />
    </div>
  );
}
