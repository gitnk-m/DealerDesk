import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Pencil, PauseCircle, PlayCircle, UserPlus, Users, RefreshCw, KeyRound } from "lucide-react";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { toast } from "@/components/ui/toaster";
import { data } from "@/data";
import { DEALER_ROLES, ROLE_LABELS } from "@/domain/constants";
import { formatDate } from "@/lib/dates";
import { useDealer, useDealerUsers, useSaveDealer } from "./queries";
import { DealerFormDialog } from "./DealerFormDialog";
import { AddAdminDialog } from "./AddAdminDialog";
import { ResetPasswordDialog } from "@/features/users/ResetPasswordDialog";
import { useLastDefined } from "@/lib/use-last-defined";
import { ActivityList } from "@/features/activity/ActivityList";
import { useRecentActivity } from "@/features/activity/queries";
import { formatMobile } from "@/lib/utils";

/** Log the visit once per dealer per page load. Hidden from the dealer; only Master sees it. */
function useRecordVisit(id) {
  const logged = React.useRef(null);
  React.useEffect(() => {
    if (!id || logged.current === id) return;
    logged.current = id;
    data.dealers.recordMasterVisit(id).catch(() => {
      // The page still works; the database refuses anyone who isn't Master anyway.
    });
  }, [id]);
}

function Detail({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{children || <span className="text-muted-foreground">Not set</span>}</dd>
    </div>
  );
}

export default function DealerDetailPage() {
  const { dealerId } = useParams();
  useRecordVisit(dealerId);
  const dealerQuery = useDealer(dealerId);
  const usersQuery = useDealerUsers(dealerId);
  const recent = useRecentActivity(dealerId);
  const save = useSaveDealer();
  const [editing, setEditing] = React.useState(false);
  const [addingAdmin, setAddingAdmin] = React.useState(false);
  const [confirmSuspend, setConfirmSuspend] = React.useState(false);
  const [switching, setSwitching] = React.useState(false);
  const [resetting, setResetting] = React.useState(null);
  const shownReset = useLastDefined(resetting);

  const back = (
    <Button asChild variant="ghost" className="self-start">
      <Link to="/master/dealers">
        <ArrowLeft aria-hidden="true" />
        All dealers
      </Link>
    </Button>
  );

  if (dealerQuery.isLoading) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {back}
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (dealerQuery.isError || !dealerQuery.data) {
    return (
      <div className="flex flex-col gap-6">
        {back}
        <Card>
          <EmptyState
            title={dealerQuery.isError ? "Couldn't load this dealer" : "Dealer not found"}
            description={dealerQuery.isError ? dealerQuery.error.message : "It may have been removed."}
            action={
              dealerQuery.isError && (
                <Button variant="outline" onClick={() => dealerQuery.refetch()}>
                  <RefreshCw aria-hidden="true" />
                  Try again
                </Button>
              )
            }
          />
        </Card>
      </div>
    );
  }

  const dealer = dealerQuery.data;
  const users = usersQuery.data ?? [];
  const activeLogins = users.filter((u) => u.active).length;
  const hasAdmin = users.some((u) => u.role === "admin" && u.active);

  async function toggleSuspended() {
    try {
      await save.mutateAsync({ id: dealer.id, version: dealer.version, values: { suspended: !dealer.suspended } });
      toast.success(dealer.suspended ? `${dealer.name} can use DealerDesk again` : `${dealer.name} is suspended`);
      setConfirmSuspend(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  const on = dealer.workshopParts;
  async function toggleWorkshop() {
    try {
      await save.mutateAsync({ id: dealer.id, version: dealer.version, values: { workshopParts: !on } });
      toast.success(`Workshop and parts switched ${on ? "off" : "on"} for ${dealer.name}`);
      setSwitching(false);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <Heading level={1}>{dealer.name}</Heading>
            <StatusBadge type="subscription" status={dealer.status} />
          </div>
          <Text tone="muted">{[dealer.city, dealer.phone, dealer.email].filter(Boolean).join(" · ") || "No contact details yet"}</Text>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            Edit dealer
          </Button>
          {dealer.suspended ? (
            <Button variant="outline" onClick={() => setConfirmSuspend(true)}>
              <PlayCircle aria-hidden="true" />
              Resume
            </Button>
          ) : (
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setConfirmSuspend(true)}>
              <PauseCircle aria-hidden="true" />
              Suspend
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Subscription</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Detail label="Starts">{formatDate(dealer.subscriptionStart)}</Detail>
            <Detail label="Ends">{formatDate(dealer.subscriptionEnd)}</Detail>
            <Detail label="Plan">{dealer.isTrial ? "Trial" : "Yearly"}</Detail>
            <Detail label="Logins">{activeLogins} of {DEALER_ROLES.length} in use</Detail>
            <Detail label="Service reminder">{dealer.serviceReminderDays} days before due</Detail>
            <Detail label="Workshop and parts">
              <span className="flex flex-wrap items-center gap-x-3">
                {on ? "On" : "Off"}
                <Button variant="link" size="sm" className="h-10 px-0" aria-label={`Switch Workshop and parts ${on ? "off" : "on"}`} onClick={() => setSwitching(true)}>Switch {on ? "off" : "on"}</Button>
              </span>
            </Detail>
            <div className="col-span-2">
              <Detail label="Notes">{dealer.notes && <span className="whitespace-pre-line font-normal">{dealer.notes}</span>}</Detail>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Logins</CardTitle>
          {!hasAdmin && !usersQuery.isLoading && !usersQuery.isError && (
            <Button onClick={() => setAddingAdmin(true)}>
              <UserPlus aria-hidden="true" />
              Add admin
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {usersQuery.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : usersQuery.isError ? (
            <EmptyState title="Couldn't load the logins" description={usersQuery.error.message} />
          ) : users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No logins yet"
              description="Add the dealership's admin. They will add the Sale, Service and Backoffice logins."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="hidden sm:table-cell">Email</TableHead>
                  <TableHead className="hidden sm:table-cell">Mobile</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-semibold">
                      {u.fullName}
                      <span className="block text-xs font-normal text-muted-foreground break-all sm:hidden">{u.email}</span>
                    </TableCell>
                    <TableCell>{ROLE_LABELS[u.role]}</TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">{u.email}</TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">{formatMobile(u.mobile)}</TableCell>
                    <TableCell><StatusBadge type="user" status={u.active ? "active" : "disabled"} /></TableCell>
                    <TableCell className="text-right">
                      {u.role === "admin" && (
                        <Button variant="ghost" onClick={() => setResetting(u)} aria-label={`Reset password for ${u.fullName}`}>
                          <KeyRound aria-hidden="true" />
                          <span className="max-sm:sr-only">Reset password</span>
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ActivityList
            entries={recent.data?.entries}
            loading={recent.isLoading}
            error={recent.error}
            moreTo={`/master/activity?dealer=${dealer.id}`}
          />
        </CardContent>
      </Card>

      <DealerFormDialog open={editing} onOpenChange={setEditing} dealer={dealer} />
      <AddAdminDialog open={addingAdmin} onOpenChange={setAddingAdmin} dealer={dealer} />
      <ResetPasswordDialog open={!!resetting} onOpenChange={(o) => !o && setResetting(null)} user={shownReset} />
      <ConfirmDialog
        open={switching}
        onOpenChange={setSwitching}
        title={`Switch Workshop and parts ${on ? "off" : "on"}?`}
        description={
          on
            ? "The dealer's logins no longer see Workshop, Spare parts and Parts sales. Nothing is deleted, and you can switch it on again at any time."
            : "The dealer's logins see Workshop, Spare parts and Parts sales, with everything that was there before."
        }
        confirmLabel={on ? "Switch off" : "Switch on"}
        cancelLabel="Go back"
        loading={save.isPending}
        onConfirm={toggleWorkshop}
      />
      <ConfirmDialog
        open={confirmSuspend}
        onOpenChange={setConfirmSuspend}
        destructive={!dealer.suspended}
        title={dealer.suspended ? `Resume ${dealer.name}?` : `Suspend ${dealer.name}?`}
        description={
          dealer.suspended
            ? "They can sign in and work again, as long as the subscription dates allow it."
            : "All their logins are locked out straight away. Their data is kept, and you can resume them at any time."
        }
        confirmLabel={dealer.suspended ? "Resume dealer" : "Suspend dealer"}
        cancelLabel="Go back"
        loading={save.isPending}
        onConfirm={toggleSuspended}
      />
    </div>
  );
}
