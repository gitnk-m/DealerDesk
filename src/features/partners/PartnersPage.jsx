import * as React from "react";
import { Plus, RefreshCw, Pencil, EyeOff, Eye } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, RowActions } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { useLastDefined } from "@/lib/use-last-defined";
import { usePartners, useSavePartner } from "./queries";
import { PartnerDialog } from "./PartnerDialog";
import { formatMobile } from "@/lib/utils";

/**
 * The vendor list and the financier list: same screen, different wording.
 * config: { kind, noun, Noun, title, intro, about, withGstin, icon, namePlaceholder, hideNote }
 */
export function PartnersPage({ config }) {
  const { access } = useAuth();
  const canWrite = access === "full";
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = usePartners(config.kind);
  const save = useSavePartner(config.kind);
  const [editing, setEditing] = React.useState(null); // null closed · "new" · partner
  const [hiding, setHiding] = React.useState(null);

  const shownEditing = useLastDefined(editing);
  const shownHiding = useLastDefined(hiding);

  // active first, then hidden; each by name (the list arrives sorted by name)
  const sorted = React.useMemo(() => [...rows].sort((a, b) => Number(a.hidden) - Number(b.hidden)), [rows]);

  const columns = React.useMemo(
    () => [
      {
        accessorKey: "name",
        header: "Name",
        meta: { variant: "strong" },
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{row.original.name}</span>
            {row.original.contactPerson && <span className="text-xs font-normal text-muted-foreground">{row.original.contactPerson}</span>}
          </span>
        ),
      },
      { accessorKey: "contactPerson", header: "Contact person" },
      { accessorKey: "mobile", header: "Mobile", meta: { variant: "muted" }, cell: ({ getValue }) => formatMobile(getValue()) },
      { accessorKey: "city", header: "City", meta: { variant: "muted" } },
      ...(config.withGstin ? [{ accessorKey: "gstin", header: "GSTIN", meta: { variant: "mono" } }] : []),
      ...(config.withParts ? [{ id: "parts", accessorFn: (p) => (p.suppliesParts ? "Yes" : ""), header: "Spare parts", meta: { variant: "muted" } }] : []),
      {
        id: "status",
        accessorFn: (p) => (p.hidden ? "hidden" : "active"),
        header: "Status",
        cell: ({ getValue }) => <StatusBadge type="listEntry" status={getValue()} />,
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        meta: { align: "right" },
        cell: ({ row }) => {
          const p = row.original;
          return (
            <RowActions
              label={`Actions for ${p.name}`}
              actions={[
                { label: "Edit", icon: Pencil, disabled: !canWrite, onSelect: () => setEditing(p) },
                p.hidden
                  ? { label: "Show again", icon: Eye, disabled: !canWrite, onSelect: () => restore(p), separatorBefore: true }
                  : { label: `Hide ${config.noun}`, icon: EyeOff, destructive: true, disabled: !canWrite, onSelect: () => setHiding(p), separatorBefore: true },
              ]}
            />
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config, canWrite]
  );

  async function restore(p) {
    try {
      await save.mutateAsync({ action: "restore", id: p.id, version: p.version });
      toast.success(`${p.name} is back on the list`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function confirmHide() {
    try {
      await save.mutateAsync({ action: "hide", id: hiding.id, version: hiding.version });
      toast.success(`${hiding.name} hidden`);
      setHiding(null);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>{config.title}</Heading>
          <Text tone="muted" className="mt-1">{config.intro}</Text>
        </div>
        <Button onClick={() => setEditing("new")} disabled={!canWrite}>
          <Plus aria-hidden="true" />
          Add {config.noun}
        </Button>
      </div>

      <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
        {isError ? (
          <EmptyState
            title={`Couldn't load the ${config.kind}`}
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
            getRowId={(p) => p.id}
            initialHidden={["contactPerson"]}
            searchPlaceholder="Name, city or mobile…"
            searchLabel={`Search ${config.kind}`}
            filters={[{ columnId: "status", label: "Statuses", options: [{ value: "active", label: "Active" }, { value: "hidden", label: "Hidden" }] }]}
            emptyState={{ icon: config.icon, title: `No ${config.kind} yet`, description: config.emptyText }}
          />
        )}
      </Card>

      <PartnerDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        config={config}
        partner={shownEditing === "new" ? null : shownEditing}
      />
      <ConfirmDialog
        open={!!hiding}
        onOpenChange={(o) => !o && setHiding(null)}
        destructive
        title={`Hide ${shownHiding?.name}?`}
        description={config.hideNote}
        confirmLabel={`Hide ${config.noun}`}
        cancelLabel="Keep it"
        loading={save.isPending}
        onConfirm={confirmHide}
      />
    </div>
  );
}
