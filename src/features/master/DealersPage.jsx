import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Plus, RefreshCw } from "lucide-react";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { STATUS_LABELS } from "@/domain/statuses";
import { DEALER_ROLES, ROLE_LABELS } from "@/domain/constants";
import { formatDate } from "@/lib/dates";
import { useDealers } from "./queries";
import { DealerFormDialog } from "./DealerFormDialog";

export default function DealersPage() {
  const navigate = useNavigate();
  const { data: dealers = [], isLoading, isError, error, refetch, isFetching } = useDealers();
  const [adding, setAdding] = React.useState(false);

  const columns = React.useMemo(
    () => [
      {
        accessorKey: "name",
        header: "Dealer",
        meta: { variant: "strong" },
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{row.original.name}</span>
            {row.original.city && <span className="text-xs font-normal text-muted-foreground">{row.original.city}</span>}
          </span>
        ),
      },
      { accessorKey: "city", header: "City" },
      {
        accessorKey: "status",
        header: "Subscription",
        cell: ({ getValue }) => <StatusBadge type="subscription" status={getValue()} />,
      },
      {
        accessorKey: "subscriptionEnd",
        header: "Ends on",
        meta: { variant: "muted" },
        cell: ({ getValue }) => formatDate(getValue()),
      },
      {
        id: "logins",
        header: "Logins",
        accessorFn: (d) => d.activeRoles.length,
        meta: { variant: "muted" },
        cell: ({ row }) => {
          const d = row.original;
          return (
            <span className="flex flex-col">
              <span>{d.activeRoles.length} of {DEALER_ROLES.length} in use</span>
              {d.activeRoles.length > 0 && <span className="text-xs">{d.activeRoles.map((r) => ROLE_LABELS[r]).join(", ")}</span>}
            </span>
          );
        },
      },
    ],
    []
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Dealers</Heading>
          <Text tone="muted" className="mt-1">Every dealership on DealerDesk, with its subscription.</Text>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          Add dealer
        </Button>
      </div>

      <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
        {isError ? (
          <EmptyState
            title="Couldn't load the dealers"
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
            data={dealers}
            loading={isLoading}
            getRowId={(d) => d.id}
            initialHidden={["city"]}
            searchPlaceholder="Dealer name or city…"
            searchLabel="Search dealers"
            filters={[
              {
                columnId: "status",
                label: "Statuses",
                options: Object.entries(STATUS_LABELS.subscription).map(([value, label]) => ({ value, label })),
              },
            ]}
            onRowClick={(d) => navigate(`/master/dealers/${d.id}`)}
            rowLabel={(d) => `Open ${d.name}`}
            emptyState={{
              icon: Building2,
              title: "No dealers yet",
              description: "Add your first dealership, then create its admin login.",
            }}
          />
        )}
      </Card>

      <DealerFormDialog
        open={adding}
        onOpenChange={setAdding}
        dealer={null}
        onSaved={(d) => navigate(`/master/dealers/${d.id}`)}
      />
    </div>
  );
}
