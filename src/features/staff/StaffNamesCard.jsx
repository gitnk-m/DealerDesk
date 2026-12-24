import * as React from "react";
import { Plus, Pencil, EyeOff, Eye, Users, RefreshCw } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { RowActions } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { toast } from "@/components/ui/toaster";
import { NameDialog } from "@/features/catalogue/NameDialog";
import { usePartners, useSavePartner } from "@/features/partners/queries";

/** The Admin's list of people who handle enquiries and bookings. Names only: they have no login. */
export function StaffNamesCard({ canWrite }) {
  const { dealer } = useAuth();
  const { data: people = [], isLoading, isError, error, refetch, isFetching } = usePartners("staffNames");
  const save = useSavePartner("staffNames");
  const [editing, setEditing] = React.useState(null); // null | "new" | a person
  const person = editing && editing !== "new" ? editing : null;
  const sorted = [...people].sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.name.localeCompare(b.name));

  async function toggle(p) {
    try {
      await save.mutateAsync({ action: p.hidden ? "restore" : "hide", id: p.id, version: p.version });
      toast.success(p.hidden ? `${p.name} can be picked again` : `${p.name} is hidden. Past records keep the name.`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function submit(name) {
    await save.mutateAsync(
      person ? { action: "update", id: person.id, version: person.version, values: { name } } : { action: "create", dealerId: dealer.id, values: { name } }
    );
    toast.success(person ? "Name saved" : `${name} added`);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle>Staff names</CardTitle>
          <CardDescription>Picked as "Handled by" on enquiries and bookings. They can't sign in.</CardDescription>
        </div>
        <Button onClick={() => setEditing("new")} disabled={!canWrite || isLoading}>
          <Plus aria-hidden="true" />
          Add name
        </Button>
      </CardHeader>
      <CardContent>
        {isError ? (
          <EmptyState
            title="Couldn't load the staff names"
            description={error.message}
            action={<Button variant="outline" onClick={() => refetch()} loading={isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        ) : isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : sorted.length === 0 ? (
          <EmptyState icon={Users} title="No staff names yet" description="Add the people who deal with your customers." />
        ) : (
          <ul>
            {sorted.map((p) => (
              <li key={p.id} className="flex min-h-12 items-center gap-3 border-b last:border-b-0">
                <span className={p.hidden ? "min-w-0 flex-1 truncate text-sm text-muted-foreground" : "min-w-0 flex-1 truncate text-sm font-medium"}>{p.name}</span>
                {p.hidden && <StatusBadge type="listEntry" status="hidden" />}
                <RowActions
                  label={`Actions for ${p.name}`}
                  actions={[
                    { label: "Change name", icon: Pencil, disabled: !canWrite, onSelect: () => setEditing(p) },
                    p.hidden
                      ? { label: "Show again", icon: Eye, disabled: !canWrite, onSelect: () => toggle(p) }
                      : { label: "Hide", icon: EyeOff, disabled: !canWrite, onSelect: () => toggle(p) },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <NameDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        title={person ? "Change name" : "Add staff name"}
        description={person ? "Past enquiries and bookings show the new name too." : "Someone who handles enquiries or bookings."}
        label="Name"
        initialName={person?.name ?? ""}
        submitLabel={person ? "Save name" : "Add name"}
        pending={save.isPending}
        onSubmit={submit}
      />
    </Card>
  );
}
