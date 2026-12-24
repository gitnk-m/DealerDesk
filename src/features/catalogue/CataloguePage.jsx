import * as React from "react";
import { Layers, Plus, RefreshCw, Pencil, EyeOff, CalendarClock } from "lucide-react";
import { useAuth } from "@/app/auth";
import { useCan } from "@/app/use-can";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RowActions } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { useLastDefined } from "@/lib/use-last-defined";
import { useCatalogue, useCatalogueChange } from "./queries";
import { NameDialog } from "./NameDialog";
import { ModelDialog } from "./ModelDialog";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function serviceText(s) {
  const when = [`${s.dueAfterDays} days`, s.dueAfterKm && `${s.dueAfterKm.toLocaleString("en-IN")} km`].filter(Boolean).join(" or ");
  return `${s.name} · ${when} · ${s.serviceType === "free" ? "Free" : "Paid"}`;
}

/**
 * Manufacturer → model (with service schedule) → variant. Admin and Backoffice keep it.
 * dialog state: { type: "maker" | "model" | "variant", maker?, model?, variant? }
 */
export default function CataloguePage() {
  const { dealer } = useAuth();
  const { canDo } = useCan();
  const canEdit = canDo("catalogue");
  const { data: tree = [], isLoading, isError, error, refetch, isFetching } = useCatalogue();
  const change = useCatalogueChange();
  const [dialog, setDialog] = React.useState(null);
  const [hiding, setHiding] = React.useState(null); // { label, name, note, run }

  const shown = useLastDefined(dialog);
  const shownHiding = useLastDefined(hiding);
  const close = (open) => !open && setDialog(null);
  const run = (fn, message) => change.mutateAsync(fn).then((r) => (toast.success(message), r));

  async function saveModel({ name, services, nameChanged, servicesChanged }) {
    const { maker, model } = dialog;
    if (!model) {
      await run((c) => c.createModel({ manufacturerId: maker.id, name, services }), `${name} added`);
      return;
    }
    if (nameChanged) await change.mutateAsync((c) => c.renameModel(model.id, model.version, name));
    if (servicesChanged) await change.mutateAsync((c) => c.setModelServices(model.id, services));
    toast.success(nameChanged || servicesChanged ? `${name} saved` : "Nothing to save");
  }

  async function confirmHide() {
    try {
      await run(hiding.run, `${hiding.name} hidden`);
      setHiding(null);
    } catch (err) {
      toast.error(err.message);
    }
  }

  const totalModels = tree.reduce((n, m) => n + m.models.length, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Catalogue</Heading>
          <Text tone="muted" className="mt-1">
            {canEdit
              ? "Manufacturers, models with their service schedules, and variants. Colours are typed in when a vehicle arrives."
              : "The bikes your dealership sells. Only an admin can change the catalogue."}
          </Text>
        </div>
        {canEdit && (
          <Button onClick={() => setDialog({ type: "maker" })}>
            <Plus aria-hidden="true" />
            Add manufacturer
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : isError ? (
        <Card>
          <EmptyState
            title="Couldn't load the catalogue"
            description={error.message}
            action={
              <Button variant="outline" onClick={() => refetch()} loading={isFetching}>
                <RefreshCw aria-hidden="true" />
                Try again
              </Button>
            }
          />
        </Card>
      ) : tree.length === 0 ? (
        <Card>
          <EmptyState
            icon={Layers}
            title="The catalogue is empty"
            description={canEdit ? "Start with a manufacturer, like Honda or TVS, then add its models and variants." : "Ask your admin to set up the catalogue."}
          />
        </Card>
      ) : (
        <>
          <Text variant="small" tone="muted">{plural(tree.length, "manufacturer")} · {plural(totalModels, "model")}</Text>
          {tree.map((maker) => (
            <Card key={maker.id}>
              <CardHeader className="items-center">
                <h2 className="font-display text-lg font-semibold">{maker.name}</h2>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <Button variant="outline" onClick={() => setDialog({ type: "model", maker })}>
                      <Plus aria-hidden="true" />
                      Add model
                    </Button>
                    <RowActions
                      label={`Actions for ${maker.name}`}
                      actions={[
                        { label: "Rename", icon: Pencil, onSelect: () => setDialog({ type: "maker", maker }) },
                        {
                          label: "Hide manufacturer",
                          icon: EyeOff,
                          destructive: true,
                          separatorBefore: true,
                          onSelect: () =>
                            setHiding({
                              name: maker.name,
                              label: "Hide manufacturer",
                              note: "Its models and variants won't be offered for new stock or bookings. Vehicles and records that already use them stay as they are.",
                              run: (c) => c.hideManufacturer(maker.id, maker.version),
                            }),
                        },
                      ]}
                    />
                  </div>
                )}
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {maker.models.length === 0 && <Text tone="muted" variant="small">No models yet.</Text>}
                {maker.models.map((model) => (
                  <section key={model.id} aria-label={`${maker.name} ${model.name}`} className="rounded-md border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold">{model.name}</h3>
                      {canEdit && (
                        <RowActions
                          label={`Actions for ${model.name}`}
                          actions={[
                            { label: "Edit model and schedule", icon: CalendarClock, onSelect: () => setDialog({ type: "model", maker, model }) },
                            { label: "Add variant", icon: Plus, onSelect: () => setDialog({ type: "variant", maker, model }) },
                            {
                              label: "Hide model",
                              icon: EyeOff,
                              destructive: true,
                              separatorBefore: true,
                              onSelect: () =>
                                setHiding({
                                  name: model.name,
                                  label: "Hide model",
                                  note: "It and its variants won't be offered for new stock or bookings. Bikes already sold keep their service schedule.",
                                  run: (c) => c.hideModel(model.id, model.version),
                                }),
                            },
                          ]}
                        />
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-muted-foreground">Variants</span>
                      {model.variants.length === 0 && <span className="text-xs text-muted-foreground">none yet</span>}
                      {model.variants.map((v) =>
                        canEdit ? (
                          <button
                            key={v.id}
                            type="button"
                            className="-my-2 inline-flex min-h-10 cursor-pointer items-center rounded-full focus-visible:outline-2 focus-visible:outline-ring"
                            aria-label={`Edit variant ${v.name}`}
                            onClick={() => setDialog({ type: "variant", maker, model, variant: v })}
                          >
                            <Badge variant="neutral" className="hover:bg-accent">{v.name}</Badge>
                          </button>
                        ) : (
                          <Badge key={v.id} variant="neutral">{v.name}</Badge>
                        )
                      )}
                      {canEdit && (
                        <Button variant="ghost" onClick={() => setDialog({ type: "variant", maker, model })}>
                          <Plus aria-hidden="true" />
                          Variant
                        </Button>
                      )}
                    </div>

                    <div className="mt-2">
                      <span className="text-xs font-medium text-muted-foreground">Service schedule</span>
                      <ol className="mt-1 flex flex-col gap-0.5 text-sm">
                        {model.services.map((s) => (
                          <li key={s.id}>{serviceText(s)}</li>
                        ))}
                      </ol>
                    </div>
                  </section>
                ))}
              </CardContent>
            </Card>
          ))}
        </>
      )}

      <NameDialog
        open={dialog?.type === "maker"}
        onOpenChange={close}
        title={shown?.maker ? `Rename ${shown.maker.name}` : "Add manufacturer"}
        label="Manufacturer name"
        placeholder="e.g. Honda"
        initialName={shown?.maker?.name ?? ""}
        submitLabel={shown?.maker ? "Save name" : "Add manufacturer"}
        pending={change.isPending}
        onSubmit={(name) =>
          dialog.maker
            ? run((c) => c.renameManufacturer(dialog.maker.id, dialog.maker.version, name), `Renamed to ${name}`)
            : run((c) => c.createManufacturer(dealer.id, name), `${name} added`)
        }
      />
      <NameDialog
        open={dialog?.type === "variant"}
        onOpenChange={close}
        title={shown?.variant ? `Edit variant ${shown.variant.name}` : `Add ${shown?.model?.name ?? ""} variant`}
        description={shown?.variant ? undefined : "Colours are not variants: they are typed in when a vehicle arrives."}
        label="Variant name"
        placeholder="e.g. Deluxe"
        initialName={shown?.variant?.name ?? ""}
        submitLabel={shown?.variant ? "Save name" : "Add variant"}
        secondaryAction={
          shown?.variant && {
            label: "Hide variant",
            onClick: () => {
              const { variant, model } = dialog;
              setDialog(null);
              setHiding({
                name: `${model.name} ${variant.name}`,
                label: "Hide variant",
                note: "It won't be offered for new stock or bookings. Vehicles and bookings that already use it stay as they are.",
                run: (c) => c.hideVariant(variant.id, variant.version),
              });
            },
          }
        }
        pending={change.isPending}
        onSubmit={(name) =>
          dialog.variant
            ? run((c) => c.renameVariant(dialog.variant.id, dialog.variant.version, name), `Renamed to ${name}`)
            : run((c) => c.createVariant(dealer.id, { modelId: dialog.model.id, name }), `${name} added`)
        }
      />
      <ModelDialog
        open={dialog?.type === "model"}
        onOpenChange={close}
        manufacturer={shown?.maker}
        model={shown?.model}
        pending={change.isPending}
        onSave={saveModel}
      />
      <ConfirmDialog
        open={!!hiding}
        onOpenChange={(o) => !o && setHiding(null)}
        destructive
        title={`Hide ${shownHiding?.name}?`}
        description={shownHiding?.note}
        confirmLabel={shownHiding?.label}
        cancelLabel="Keep it"
        loading={change.isPending}
        onConfirm={confirmHide}
      />
    </div>
  );
}
