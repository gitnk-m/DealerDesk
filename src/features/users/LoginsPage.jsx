import * as React from "react";
import { RefreshCw, UserPlus, UserX, UserCheck, KeyRound, ShieldCheck, Bike, Wrench, FileText } from "lucide-react";
import { useAuth } from "@/app/auth";
import { useCan } from "@/app/use-can";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { RowActions } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { useLastDefined } from "@/lib/use-last-defined";
import { DEALER_ROLES, ROLE_LABELS } from "@/domain/constants";
import { formatMobile } from "@/lib/utils";
import { StaffNamesCard } from "@/features/staff/StaffNamesCard";
import { AddLoginDialog } from "./AddLoginDialog";
import { ResetPasswordDialog } from "./ResetPasswordDialog";
import { useLogins, useCreateLogin, useSetActive } from "./queries";

const ROLES = {
  admin: { icon: ShieldCheck, work: "Everything in the dealership." },
  sale: { icon: Bike, work: "Enquiries, bookings, retail and receiving bikes." },
  service: { icon: Wrench, work: "Service follow-up calls, receiving and selling spare parts." },
  backoffice: { icon: FileText, work: "Accounts, insurance, registration, service calls, enquiries, receiving bikes and parts, the parts list and the catalogue." },
};

/** One of the four logins: who has it, or a button to add it. */
function LoginCard({ role, login, loading, isMe, canWrite, onAdd, onReset, onDisable }) {
  const { icon: Icon, work } = ROLES[role];
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted">
            <Icon className="size-5 text-foreground" />
          </span>
          <div className="min-w-0">
            <CardTitle>{ROLE_LABELS[role]}</CardTitle>
            <CardDescription>{work}</CardDescription>
          </div>
        </div>
        {login && !isMe && role !== "admin" && (
          <RowActions
            label={`Actions for the ${ROLE_LABELS[role]} login`}
            actions={[
              { label: "Reset password", icon: KeyRound, disabled: !canWrite, onSelect: () => onReset(login) },
              { label: "Disable login", icon: UserX, destructive: true, separatorBefore: true, disabled: !canWrite, onSelect: () => onDisable(login) },
            ]}
          />
        )}
      </CardHeader>
      <CardContent className="mt-auto">
        {loading ? (
          <Skeleton className="h-14 w-full" />
        ) : login ? (
          <div className="flex items-start justify-between gap-3 rounded-md border px-3 py-2.5">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-semibold">
                {login.fullName}{isMe && <span className="font-normal text-muted-foreground"> (you)</span>}
              </span>
              <span className="text-[13px] break-all text-muted-foreground">{login.email}</span>
              {login.mobile && <span className="text-[13px] text-muted-foreground">{formatMobile(login.mobile)}</span>}
            </span>
            <StatusBadge type="user" status="active" />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed px-3 py-2.5">
            <Text variant="small" tone="muted">No login yet.</Text>
            {role !== "admin" && (
              <Button variant="outline" onClick={() => onAdd(role)} disabled={!canWrite}>
                <UserPlus aria-hidden="true" />
                Add {ROLE_LABELS[role]} login
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Admin: the dealership's four logins, earlier ones that are switched off, and the staff names. */
export default function LoginsPage() {
  const { profile } = useAuth();
  const { canDo } = useCan();
  const canWrite = canDo("settings");
  const { data: logins = [], isLoading, isError, error, refetch, isFetching } = useLogins();
  const setActive = useSetActive();
  const [adding, setAdding] = React.useState(null); // a role
  const [toggling, setToggling] = React.useState(null); // a login
  const [resetting, setResetting] = React.useState(null); // a login
  const shownRole = useLastDefined(adding) ?? "sale";
  const shownToggle = useLastDefined(toggling);
  const shownReset = useLastDefined(resetting);
  const createLogin = useCreateLogin(shownRole);

  const activeOf = (role) => logins.find((u) => u.role === role && u.active);
  const disabled = logins.filter((u) => !u.active);
  const inUse = DEALER_ROLES.filter(activeOf).length;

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
      <div>
        <Heading level={1}>Logins</Heading>
        <Text tone="muted" className="mt-1">
          {isLoading || isError ? "Your dealership has four logins, one for each kind of work." : `${inUse} of 4 logins in use, one for each kind of work.`}
        </Text>
      </div>

      {isError ? (
        <Card className="p-4">
          <EmptyState
            title="Couldn't load the logins"
            description={error.message}
            action={<Button variant="outline" onClick={() => refetch()} loading={isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        </Card>
      ) : (
        <section aria-label="Logins" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {DEALER_ROLES.map((role) => (
            <LoginCard
              key={role}
              role={role}
              login={activeOf(role)}
              loading={isLoading}
              isMe={activeOf(role)?.id === profile.id}
              canWrite={canWrite}
              onAdd={setAdding}
              onReset={setResetting}
              onDisable={setToggling}
            />
          ))}
        </section>
      )}

      {disabled.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Disabled logins</CardTitle>
              <CardDescription>They can't sign in. Their past work stays in the records.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul>
              {disabled.map((u) => {
                const usable = DEALER_ROLES.includes(u.role) && u.role !== "admin";
                const blocked = usable && activeOf(u.role);
                return (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b py-2.5 last:border-b-0">
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm font-medium">{u.fullName} <span className="font-normal text-muted-foreground">· {ROLE_LABELS[u.role]}</span></span>
                      <span className="text-[13px] break-all text-muted-foreground">{u.email}</span>
                    </span>
                    {blocked ? (
                      <Text variant="small" tone="muted">Another {ROLE_LABELS[u.role]} login is active.</Text>
                    ) : usable && (
                      <Button variant="ghost" onClick={() => setToggling(u)} disabled={!canWrite}>
                        <UserCheck aria-hidden="true" />
                        Re-enable
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      <StaffNamesCard canWrite={canWrite} />

      <AddLoginDialog
        open={Boolean(adding)}
        onOpenChange={(o) => !o && setAdding(null)}
        mutation={createLogin}
        who={ROLE_LABELS[shownRole]}
        title={`Add ${ROLE_LABELS[shownRole]} login`}
        description={ROLES[shownRole].work}
      />
      <ResetPasswordDialog open={!!resetting} onOpenChange={(o) => !o && setResetting(null)} user={shownReset} />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        destructive={shownToggle?.active}
        title={shownToggle?.active ? `Disable ${shownToggle?.fullName}'s login?` : `Re-enable ${shownToggle?.fullName}'s login?`}
        description={
          shownToggle?.active
            ? `They lose access straight away. Their past work stays, and you can then add a new ${ROLE_LABELS[shownToggle?.role]} login.`
            : "They can sign in again with their old password."
        }
        confirmLabel={shownToggle?.active ? "Disable login" : "Re-enable login"}
        loading={setActive.isPending}
        onConfirm={confirmToggle}
      />
    </div>
  );
}
