import * as React from "react";
import { RefreshCw, UserPlus, Users, ArrowRightLeft, UserX, UserCheck, KeyRound } from "lucide-react";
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
import { ROLE_LABELS } from "@/domain/constants";
import { AddLoginDialog } from "./AddLoginDialog";
import { MoveCustomersDialog } from "./MoveCustomersDialog";
import { ResetPasswordDialog } from "./ResetPasswordDialog";
import { useUsers, useCreateExecutive, useSetActive } from "./queries";
import { formatMobile } from "@/lib/utils";

export default function UsersPage() {
  const { profile, dealer, access } = useAuth();
  const { data: people = [], isLoading, isError, error, refetch, isFetching } = useUsers();
  const createExecutive = useCreateExecutive();
  const setActive = useSetActive();
  const [adding, setAdding] = React.useState(false);
  const [moving, setMoving] = React.useState(null); // { from, forDisable }
  const [toggling, setToggling] = React.useState(null); // user row
  const [resetting, setResetting] = React.useState(null); // user row
  const shownReset = useLastDefined(resetting);

  const shownToggle = useLastDefined(toggling);
  const shownMove = useLastDefined(moving);
  const canWrite = access === "full";
  const limit = dealer?.executiveLimit ?? 0;
  const activeExecutives = people.filter((p) => p.role === "executive" && p.active).length;
  const atLimit = activeExecutives >= limit;

  const startToggle = React.useCallback((user) => {
    if (user.active && user.customers > 0) setMoving({ from: user, forDisable: true });
    else setToggling(user);
  }, []);

  const columns = React.useMemo(
    () => [
      {
        accessorKey: "fullName",
        header: "Name",
        meta: { variant: "strong" },
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{row.original.fullName}{row.original.id === profile.id && <span className="font-normal text-muted-foreground"> (you)</span>}</span>
            <span className="text-xs font-normal break-all text-muted-foreground">{row.original.email}</span>
          </span>
        ),
      },
      { accessorKey: "email", header: "Email" },
      { accessorKey: "role", header: "Role", cell: ({ getValue }) => ROLE_LABELS[getValue()] },
      {
        accessorKey: "mobile",
        header: "Mobile",
        meta: { variant: "muted" },
        cell: ({ getValue }) => formatMobile(getValue()),
      },
      { accessorKey: "customers", header: "Customers", meta: { align: "right" } },
      {
        id: "status",
        accessorFn: (u) => (u.active ? "active" : "disabled"),
        header: "Status",
        cell: ({ getValue }) => <StatusBadge type="user" status={getValue()} />,
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        meta: { align: "right" },
        cell: ({ row }) => {
          const u = row.original;
          const isExecutive = u.role === "executive";
          return (
            <RowActions
              label={`Actions for ${u.fullName}`}
              actions={[
                {
                  label: "Move customers",
                  icon: ArrowRightLeft,
                  disabled: !canWrite || u.customers === 0,
                  onSelect: () => setMoving({ from: u, forDisable: false }),
                },
                isExecutive && {
                  label: "Reset password",
                  icon: KeyRound,
                  disabled: !canWrite,
                  onSelect: () => setResetting(u),
                },
                isExecutive && u.active && {
                  label: "Disable login",
                  icon: UserX,
                  destructive: true,
                  separatorBefore: true,
                  disabled: !canWrite,
                  onSelect: () => startToggle(u),
                },
                isExecutive && !u.active && {
                  label: "Re-enable login",
                  icon: UserCheck,
                  separatorBefore: true,
                  disabled: !canWrite,
                  onSelect: () => startToggle(u),
                },
              ].filter(Boolean)}
            />
          );
        },
      },
    ],
    [profile.id, canWrite, startToggle]
  );

  async function confirmToggle() {
    const u = toggling;
    try {
      await setActive.mutateAsync({ id: u.id, active: !u.active });
      toast.success(u.active ? `${u.fullName} can no longer sign in` : `${u.fullName} can sign in again`);
      setToggling(null);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Users</Heading>
          <Text tone="muted" className="mt-1">
            {isLoading ? "Logins for your dealership." : `${activeExecutives} of ${limit} executives in use.`}
          </Text>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Button onClick={() => setAdding(true)} disabled={!canWrite || isLoading || atLimit}>
            <UserPlus aria-hidden="true" />
            Add executive
          </Button>
          {atLimit && !isLoading && (
            <Text variant="small" tone="muted">Limit reached. Disable an executive, or ask DealerDesk to raise it.</Text>
          )}
        </div>
      </div>

      <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
        {isError ? (
          <EmptyState
            title="Couldn't load the users"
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
            data={people}
            loading={isLoading}
            getRowId={(u) => u.id}
            initialHidden={["email"]}
            searchPlaceholder="Name, email or mobile…"
            searchLabel="Search users"
            filters={[
              { columnId: "status", label: "Statuses", options: [{ value: "active", label: "Active" }, { value: "disabled", label: "Disabled" }] },
            ]}
            emptyState={{ icon: Users, title: "No users yet", description: "Add your executives so they can sign in." }}
          />
        )}
      </Card>

      <AddLoginDialog
        open={adding}
        onOpenChange={setAdding}
        mutation={createExecutive}
        who="executive"
        title="Add executive"
        description={`${activeExecutives} of ${limit} executives in use. They will see only their own customers.`}
      />
      <ResetPasswordDialog open={!!resetting} onOpenChange={(o) => !o && setResetting(null)} user={shownReset} />
      <MoveCustomersDialog
        open={!!moving}
        onOpenChange={(o) => !o && setMoving(null)}
        from={shownMove?.from}
        forDisable={shownMove?.forDisable}
        people={people}
        onMoved={() => moving?.forDisable && setToggling({ ...moving.from, customers: 0 })}
      />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        destructive={shownToggle?.active}
        title={shownToggle?.active ? `Disable ${shownToggle?.fullName}'s login?` : `Re-enable ${shownToggle?.fullName}'s login?`}
        description={
          shownToggle?.active
            ? "They lose access straight away and can't sign in again. Their past work stays in the records. This frees one executive place."
            : "They can sign in again with their old password. This uses one executive place."
        }
        confirmLabel={shownToggle?.active ? "Disable login" : "Re-enable login"}
        loading={setActive.isPending}
        onConfirm={confirmToggle}
      />
    </div>
  );
}
