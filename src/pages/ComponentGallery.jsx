import * as React from "react";
import { addDays, subDays, format } from "date-fns";
import {
  Plus, Download, Moon, Sun, Phone, CalendarCheck, Ban, Eye, UserRoundCog, Bike, CheckCircle2, XCircle, ArrowRightLeft, PackageOpen,
} from "lucide-react";
import { Heading, Text, Mono } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge, STATUSES } from "@/components/ui/status-badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input, MobileInput, SearchInput } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, FieldGroup } from "@/components/ui/form-field";
import { SimpleSelect } from "@/components/ui/select";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker, DATE_FORMAT } from "@/components/ui/date-picker";
import { CheckboxField } from "@/components/ui/checkbox";
import { RadioGroup, RadioOption } from "@/components/ui/radio-group";
import {
  Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetBody, SheetFooter } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable, RowActions } from "@/components/ui/data-table";
import { Timeline } from "@/components/ui/timeline";
import { toast } from "@/components/ui/toaster";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/StatCard";

/* ---------- Sample data (for this page only) ---------- */

const CATALOGUE = {
  Honda: { "Activa 6G": ["Standard", "Deluxe", "H-Smart"], "Shine 125": ["Drum", "Disc"] },
  TVS: { "Jupiter 110": ["Base", "ZX Disc", "SmartXonnect"], "Apache RTR 160": ["Drum", "Disc", "4V"] },
  Bajaj: { "Pulsar 150": ["Single Disc", "Twin Disc"], "Chetak": ["Urbane", "Premium"] },
};
const COLOURS = ["Pearl White", "Matte Black", "Racing Red", "Glossy Grey", "Mat Axis Grey", "Starlight Blue"];
const STATUS_KEYS = ["in_stock", "in_stock", "in_stock", "blocked", "retailed"];

const STOCK = Array.from({ length: 24 }, (_, i) => {
  const makes = Object.keys(CATALOGUE);
  const make = makes[i % 3];
  const models = Object.keys(CATALOGUE[make]);
  const model = models[i % models.length];
  const variants = CATALOGUE[make][model];
  return {
    id: `v${i + 1}`,
    manufacturer: make,
    model,
    variant: variants[i % variants.length],
    colour: COLOURS[(i * 5) % COLOURS.length],
    chassis: `ME4${["JF", "KC", "DH"][i % 3]}${(50 + i).toString().padStart(2, "0")}${"ABCDEFGH"[i % 8]}R${(204518 + i * 731).toString().slice(0, 6)}`.slice(0, 17).padEnd(17, "0"),
    received: subDays(new Date(), 2 + ((i * 7) % 60)),
    status: STATUS_KEYS[i % STATUS_KEYS.length],
  };
});

const FOLLOW_UPS = [
  { id: "f3", icon: CalendarCheck, tone: "success", title: "Booked: TVS Jupiter 110 ZX Disc, Starlight Blue", description: "Customer confirmed. Vehicle blocked: ME4KC51BR2049", meta: `Priya S · ${format(new Date(), DATE_FORMAT)}, 11:20` },
  { id: "f2", icon: Phone, tone: "info", title: "Called: asked for blue colour", description: "Wants delivery before Pongal. Call again on Friday.", meta: `Priya S · ${format(subDays(new Date(), 3), DATE_FORMAT)}, 16:05` },
  { id: "f1", icon: Plus, title: "Enquiry created: walk-in", description: "Interested in Jupiter 110. Test ride done.", meta: `Priya S · ${format(subDays(new Date(), 6), DATE_FORMAT)}, 10:40` },
];

const ACTIVITY = [
  { id: "a2", icon: ArrowRightLeft, tone: "accent", title: "Customer moved from Karthik R to Priya S", description: "Reason: Karthik R left the company", meta: `Admin: Ragav G · ${format(subDays(new Date(), 1), DATE_FORMAT)}, 09:12` },
  { id: "a1", icon: XCircle, tone: "danger", title: "Booking cancelled", description: "Vehicle ME4DH52CR2050 released to stock", meta: `Admin: Ragav G · ${format(subDays(new Date(), 4), DATE_FORMAT)}, 18:30` },
];

/* ---------- Page ---------- */

function Section({ id, title, description, children }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div>
        <Heading level={2} id={id}>{title}</Heading>
        {description && <Text tone="muted" className="mt-1">{description}</Text>}
      </div>
      {children}
    </section>
  );
}

function Swatch({ title, children }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">{children}</CardContent>
    </Card>
  );
}

export default function ComponentGallery() {
  const [dark, setDark] = React.useState(() => document.documentElement.classList.contains("dark"));
  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  return (
    <div className="flex max-w-6xl flex-col gap-10 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Text variant="caption" tone="accent">Design system · for review</Text>
          <Heading level={1} className="mt-1">Component gallery</Heading>
          <Text tone="muted" className="mt-1 max-w-2xl">
            Every building block of DealerDesk, in every state, with sample showroom data. Nothing on this page is saved.
          </Text>
        </div>
        <Button variant="outline" onClick={() => setDark((d) => !d)}>
          {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          {dark ? "Light mode" : "Dark mode"}
        </Button>
      </header>

      <TypographySection />
      <ButtonsSection />
      <BadgesSection />
      <FormSection />
      <DialogsSection />
      <TableSection />
      <TabsTimelineSection />
      <FeedbackSection />
    </div>
  );
}

/* ---------- Typography ---------- */

function TypographySection() {
  return (
    <Section id="s-type" title="Text" description="Space Grotesk for titles and numbers, Inter for everything else, mono for chassis and invoice numbers.">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div><Text variant="caption" tone="muted">Heading 1 · 30 px</Text><Heading level={1}>Vehicle stock</Heading></div>
          <div><Text variant="caption" tone="muted">Heading 2 · 22 px</Text><Heading level={2}>Today's follow-ups</Heading></div>
          <div><Text variant="caption" tone="muted">Heading 3 · 16 px</Text><Heading level={3}>Customer details</Heading></div>
          <div><Text variant="caption" tone="muted">Lead · 15 px</Text><Text variant="lead">Every vehicle in the showroom, with its status.</Text></div>
          <div><Text variant="caption" tone="muted">Body · 14 px</Text><Text>Booking saved. The vehicle is blocked for this customer until retail or cancellation.</Text></div>
          <div><Text variant="caption" tone="muted">Small · 13 px</Text><Text variant="small" tone="muted">Last updated 18/12/2026, 10:42 by Priya S</Text></div>
          <div className="flex flex-wrap gap-6">
            <div><Text variant="caption" tone="muted">Chassis no. (mono)</Text><Mono>ME4KC51BR2049187</Mono></div>
            <div><Text variant="caption" tone="muted">Engine no. (mono)</Text><Mono>JC85E2104821</Mono></div>
            <div><Text variant="caption" tone="muted">Tones</Text>
              <div className="flex gap-3"><Text tone="success">Done</Text><Text tone="danger">Overdue</Text><Text tone="accent">Needs attention</Text></div>
            </div>
          </div>
        </CardContent>
      </Card>
    </Section>
  );
}

/* ---------- Buttons ---------- */

function ButtonsSection() {
  const [saving, setSaving] = React.useState(false);
  const save = () => {
    setSaving(true);
    setTimeout(() => { setSaving(false); toast.success("Enquiry saved"); }, 1200);
  };
  return (
    <Section id="s-buttons" title="Buttons" description="One orange button per screen for the main action. Labels are verbs.">
      <div className="grid gap-4 md:grid-cols-2">
        <Swatch title="Variants">
          <Button><Plus aria-hidden="true" />Add vehicle</Button>
          <Button variant="outline"><Download aria-hidden="true" />Export</Button>
          <Button variant="navy">Log follow-up</Button>
          <Button variant="ghost">View all</Button>
          <Button variant="destructive">Cancel booking</Button>
          <Button variant="link">Open customer</Button>
        </Swatch>
        <Swatch title="Sizes and states">
          <Button size="sm" variant="outline">Small</Button>
          <Button variant="outline">Default</Button>
          <Button size="lg">Confirm delivery</Button>
          <Button size="icon" variant="outline" aria-label="Call customer"><Phone aria-hidden="true" /></Button>
          <Button disabled>Disabled</Button>
          <Button loading={saving} onClick={save}>{saving ? "Saving…" : "Save enquiry (try me)"}</Button>
        </Swatch>
      </div>
    </Section>
  );
}

/* ---------- Badges ---------- */

function BadgesSection() {
  return (
    <Section id="s-badges" title="Status badges" description="Every status in the workflow, always shown in words. Colour only supports the word.">
      <Card>
        <CardContent className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(STATUSES).map(([type, map]) => (
            <div key={type} className="flex flex-col gap-2">
              <Text variant="caption" tone="muted">{type}</Text>
              <div className="flex flex-wrap gap-2">
                {Object.keys(map).map((s) => <StatusBadge key={s} type={type} status={s} />)}
              </div>
            </div>
          ))}
          <div className="flex flex-col gap-2">
            <Text variant="caption" tone="muted">Plain badges</Text>
            <div className="flex flex-wrap gap-2">
              <Badge>Free service</Badge><Badge variant="info">Paid service</Badge><Badge variant="warning">3 due today</Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </Section>
  );
}

/* ---------- Forms ---------- */

function FormSection() {
  const empty = { name: "", mobile: "", make: "", model: "", variant: "", colour: "", source: "walk_in", followUp: null, notes: "", testRide: false };
  const [v, setV] = React.useState(empty);
  const [errors, setErrors] = React.useState({});
  const [saving, setSaving] = React.useState(false);
  const set = (k) => (val) => {
    setV((p) => ({ ...p, [k]: val?.target ? val.target.value : val }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e)); // an error clears as soon as the field is changed
  };

  const models = v.make ? Object.keys(CATALOGUE[v.make]) : [];
  const variants = v.make && v.model ? CATALOGUE[v.make][v.model] : [];

  const validate = () => {
    const e = {};
    if (!v.name.trim()) e.name = "Enter the customer's name.";
    if (!/^[6-9]\d{9}$/.test(v.mobile)) e.mobile = "Mobile number must be 10 digits and start with 6, 7, 8 or 9.";
    if (!v.make) e.make = "Choose a manufacturer.";
    if (!v.model) e.model = "Choose a model.";
    if (!v.followUp) e.followUp = "Pick the date of the next follow-up.";
    return e;
  };

  const submit = (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    const count = Object.keys(e).length;
    if (count) {
      toast.error("Check the highlighted fields", { description: count === 1 ? "1 field needs attention." : `${count} fields need attention.` });
      return;
    }
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      toast.success("Enquiry saved", { description: `${v.name} · next follow-up ${format(v.followUp, DATE_FORMAT)}` });
      setV(empty);
      setErrors({});
    }, 1000);
  };

  return (
    <Section id="s-forms" title="Form fields" description="A sample New enquiry form. Press Save enquiry with empty fields to see the error messages.">
      <Card>
        <form onSubmit={submit} noValidate>
          <CardHeader>
            <div>
              <CardTitle>New enquiry</CardTitle>
              <CardDescription>Fields marked * are required.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-x-5 gap-y-4 md:grid-cols-2">
            <FormField label="Customer name" required error={errors.name}>
              <Input value={v.name} onChange={set("name")} autoComplete="name" />
            </FormField>
            <FormField label="Mobile number" required hint="10 digits" error={errors.mobile}>
              <MobileInput value={v.mobile} onChange={set("mobile")} />
            </FormField>
            <FormField label="Manufacturer" required error={errors.make}>
              <SimpleSelect
                value={v.make}
                onValueChange={(m) => { setV((p) => ({ ...p, make: m, model: "", variant: "" })); setErrors((e) => ({ ...e, make: undefined })); }}
                options={Object.keys(CATALOGUE)}
                placeholder="Choose manufacturer"
              />
            </FormField>
            <FormField label="Model" required error={errors.model}>
              <SimpleSelect
                value={v.model}
                onValueChange={(m) => { setV((p) => ({ ...p, model: m, variant: "" })); setErrors((e) => ({ ...e, model: undefined })); }}
                options={models}
                placeholder={v.make ? "Choose model" : "Choose a manufacturer first"}
                disabled={!v.make}
              />
            </FormField>
            <FormField label="Variant" optional>
              <SimpleSelect value={v.variant} onValueChange={set("variant")} options={variants} placeholder="Any variant" disabled={!v.model} />
            </FormField>
            <FormField label="Colour" optional hint="Pick a colour or type a new one">
              <Combobox
                value={v.colour}
                onChange={set("colour")}
                options={COLOURS}
                allowCreate
                placeholder="Any colour"
                searchPlaceholder="Search or type a colour…"
                createLabel={(t) => `Add new colour "${t}"`}
              />
            </FormField>
            <FormField label="Next follow-up" required error={errors.followUp} hint="Can't be in the past">
              <DatePicker value={v.followUp} onChange={set("followUp")} minDate={new Date()} />
            </FormField>
            <FieldGroup legend="Source">
              <RadioGroup value={v.source} onValueChange={set("source")} className="flex-row flex-wrap gap-x-5">
                <RadioOption value="walk_in" label="Walk-in" />
                <RadioOption value="phone" label="Phone" />
                <RadioOption value="referral" label="Referral" />
              </RadioGroup>
            </FieldGroup>
            <FormField label="Notes" optional className="md:col-span-2">
              <Textarea value={v.notes} onChange={set("notes")} placeholder="What did the customer ask for?" />
            </FormField>
            <CheckboxField
              label="Test ride done"
              description="Tick if the customer has taken a test ride."
              checked={v.testRide}
              onCheckedChange={(c) => setV((p) => ({ ...p, testRide: c === true }))}
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-end sm:justify-end md:col-span-2">
              <Button type="button" variant="outline" onClick={() => { setV(empty); setErrors({}); }}>Clear form</Button>
              <Button type="submit" loading={saving}>Save enquiry</Button>
            </div>
          </CardContent>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Swatch title="Search box">
          <SearchInput aria-label="Search customers" placeholder="Name or mobile…" />
        </Swatch>
        <Swatch title="Disabled field">
          <FormField label="Chassis no." className="w-full" hint="Can't be changed after the vehicle is received">
            <Input value="ME4KC51BR2049187" disabled readOnly className="font-mono" />
          </FormField>
        </Swatch>
        <Swatch title="Field with an error">
          <FormField label="Chassis no." required className="w-full" error="Chassis number must be 17 characters.">
            <Input defaultValue="ME4KC51BR20" className="font-mono" />
          </FormField>
        </Swatch>
      </div>
    </Section>
  );
}

/* ---------- Dialogs ---------- */

function DialogsSection() {
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);
  const [outcome, setOutcome] = React.useState("call_again");
  const [nextDate, setNextDate] = React.useState(addDays(new Date(), 2));

  const cancelBooking = () => {
    setCancelling(true);
    setTimeout(() => {
      setCancelling(false);
      setConfirmOpen(false);
      toast("Booking cancelled", { description: "Vehicle ME4DH52CR2050 is back in stock." });
    }, 1000);
  };

  return (
    <Section id="s-dialogs" title="Dialogs and side panel" description="Dialogs for short tasks, a confirmation before anything hard to undo, and a side panel for record details.">
      <div className="grid gap-4 md:grid-cols-3">
        <Swatch title="Dialog with a form">
          <Dialog>
            <DialogTrigger asChild><Button variant="navy"><Phone aria-hidden="true" />Log follow-up</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Log follow-up</DialogTitle>
                <DialogDescription>Arun Kumar · +91 98431 22075 · Jupiter 110 ZX Disc</DialogDescription>
              </DialogHeader>
              <DialogBody className="flex flex-col gap-4">
                <FieldGroup legend="Outcome" required>
                  <RadioGroup value={outcome} onValueChange={setOutcome}>
                    <RadioOption value="call_again" label="Follow up again" description="Customer is still deciding." />
                    <RadioOption value="booked" label="Booked" description="Go on to create the booking." />
                    <RadioOption value="lost" label="Lost" description="You'll be asked for a reason." />
                  </RadioGroup>
                </FieldGroup>
                <FormField label="What was discussed" required>
                  <Textarea placeholder="e.g. Asked for blue colour, call on Friday" />
                </FormField>
                {outcome === "call_again" && (
                  <FormField label="Next follow-up" required>
                    <DatePicker value={nextDate} onChange={setNextDate} minDate={new Date()} />
                  </FormField>
                )}
              </DialogBody>
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                <DialogClose asChild><Button onClick={() => toast.success("Follow-up logged")}>Save follow-up</Button></DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </Swatch>

        <Swatch title="Confirmation">
          <Button variant="outline" onClick={() => setConfirmOpen(true)}><Ban aria-hidden="true" />Cancel booking…</Button>
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            destructive
            title="Cancel this booking?"
            description="The blocked vehicle ME4DH52CR2050 goes back to stock, and the booking can't be reopened."
            confirmLabel="Cancel booking"
            cancelLabel="Keep booking"
            loading={cancelling}
            onConfirm={cancelBooking}
          />
        </Swatch>

        <Swatch title="Side panel">
          <CustomerSheet />
        </Swatch>
      </div>
    </Section>
  );
}

function CustomerSheet() {
  return (
    <Sheet>
      <SheetTrigger asChild><Button variant="outline"><Eye aria-hidden="true" />Open customer</Button></SheetTrigger>
      <SheetContent size="lg">
        <SheetHeader>
          <div className="flex items-center gap-2"><SheetTitle>Arun Kumar</SheetTitle><StatusBadge type="booking" status="vehicle_blocked" /></div>
          <SheetDescription>+91 98431 22075 · Arani · Owner: Priya S</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <Tabs defaultValue="history">
            <TabsList>
              <TabsTrigger value="history">Follow-ups</TabsTrigger>
              <TabsTrigger value="vehicles" count={1}>Vehicles</TabsTrigger>
              <TabsTrigger value="services" count={0}>Services</TabsTrigger>
            </TabsList>
            <TabsContent value="history"><Timeline items={FOLLOW_UPS} /></TabsContent>
            <TabsContent value="vehicles">
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Vehicle</dt><dd className="font-semibold">TVS Jupiter 110 · ZX Disc</dd>
                <dt className="text-muted-foreground">Colour</dt><dd>Starlight Blue</dd>
                <dt className="text-muted-foreground">Chassis no.</dt><dd><Mono>ME4KC51BR2049187</Mono></dd>
                <dt className="text-muted-foreground">Status</dt><dd><StatusBadge type="vehicle" status="blocked" /></dd>
              </dl>
            </TabsContent>
            <TabsContent value="services">
              <EmptyState icon={Bike} title="No services yet" description="Services are created from the model's schedule when the vehicle is retailed." />
            </TabsContent>
          </Tabs>
        </SheetBody>
        <SheetFooter>
          <Button variant="outline">Log follow-up</Button>
          <Button>Record retail</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/* ---------- Table ---------- */

function TableSection() {
  const [loading, setLoading] = React.useState(false);
  const [empty, setEmpty] = React.useState(false);

  const columns = React.useMemo(
    () => [
      { accessorKey: "model", header: "Model", meta: { variant: "strong" }, cell: ({ row }) => `${row.original.manufacturer} ${row.original.model}` },
      { accessorKey: "variant", header: "Variant", meta: { variant: "muted" } },
      { accessorKey: "colour", header: "Colour", meta: { variant: "muted" } },
      { accessorKey: "chassis", header: "Chassis no.", meta: { variant: "mono" } },
      { accessorKey: "received", header: "Received", sortingFn: "datetime", cell: ({ getValue }) => format(getValue(), DATE_FORMAT), meta: { variant: "muted" } },
      { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge type="vehicle" status={getValue()} /> },
      { accessorKey: "manufacturer", header: "Manufacturer", enableHiding: true },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        meta: { align: "right" },
        cell: ({ row }) => (
          <RowActions
            label={`Actions for ${row.original.chassis}`}
            actions={[
              { label: "View vehicle", icon: Eye, onSelect: () => toast(`Opening ${row.original.chassis}`) },
              { label: "Block for a booking", icon: CalendarCheck, disabled: row.original.status !== "in_stock", onSelect: () => toast.success("Vehicle blocked") },
              { label: "Move to another executive", icon: UserRoundCog, onSelect: () => {} , disabled: true },
              { label: "Release to stock", icon: PackageOpen, destructive: true, separatorBefore: true, disabled: row.original.status !== "blocked", onSelect: () => toast("Released") },
            ]}
          />
        ),
      },
    ],
    []
  );

  return (
    <Section id="s-table" title="Data table" description="Sort by clicking a column heading, search across every column, filter by status or manufacturer, and page through. Click a row to open it.">
      <DataTable
        columns={columns}
        data={empty ? [] : STOCK}
        loading={loading}
        pageSize={8}
        searchPlaceholder="Model, colour or chassis no.…"
        filters={[
          { columnId: "status", label: "Statuses", options: Object.entries(STATUSES.vehicle).map(([value, [label]]) => ({ value, label })) },
          { columnId: "manufacturer", label: "Manufacturers", options: Object.keys(CATALOGUE).map((m) => ({ value: m, label: m })) },
        ]}
        toolbar={
          <>
            <Button variant="ghost" size="sm" onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1500); }}>Show loading</Button>
            <Button variant="ghost" size="sm" onClick={() => setEmpty((e) => !e)}>{empty ? "Show data" : "Show empty"}</Button>
            <Button variant="outline" size="sm"><Download aria-hidden="true" />Export</Button>
          </>
        }
        emptyState={{ icon: Bike, title: "No vehicles in stock", description: "Add the vehicles that are in the showroom to start blocking them for bookings.", action: <Button size="sm"><Plus aria-hidden="true" />Add vehicle</Button> }}
        onRowClick={(r) => toast(`${r.manufacturer} ${r.model}`, { description: `Chassis ${r.chassis}` })}
        rowLabel={(r) => `${r.manufacturer} ${r.model}, ${r.colour}, chassis ${r.chassis}`}
        initialHidden={["manufacturer"]}
      />
    </Section>
  );
}

/* ---------- Tabs and timeline ---------- */

function TabsTimelineSection() {
  return (
    <Section id="s-history" title="Tabs and timeline" description="Tabs split a record into parts. The timeline shows follow-up history and the activity log.">
      <Card>
        <CardContent>
          <Tabs defaultValue="followups">
            <TabsList>
              <TabsTrigger value="followups" count={3}>Follow-up history</TabsTrigger>
              <TabsTrigger value="activity" count={2}>Activity log</TabsTrigger>
            </TabsList>
            <TabsContent value="followups"><Timeline items={FOLLOW_UPS} /></TabsContent>
            <TabsContent value="activity"><Timeline items={ACTIVITY} /></TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </Section>
  );
}

/* ---------- Feedback ---------- */

function FeedbackSection() {
  return (
    <Section id="s-feedback" title="Feedback" description="Messages after an action, loading states, empty lists and number tiles.">
      <div className="grid gap-4 md:grid-cols-2">
        <Swatch title="Toast messages">
          <Button variant="outline" onClick={() => toast.success("Vehicle blocked", { description: "ME4KC51BR2049187 is held for Arun Kumar." })}>
            <CheckCircle2 aria-hidden="true" />Success
          </Button>
          <Button variant="outline" onClick={() => toast.error("Couldn't block the vehicle", { description: "Another executive blocked it a moment ago. Pick another one." })}>
            <XCircle aria-hidden="true" />Error
          </Button>
          <Button variant="outline" onClick={() => toast("Matching vehicle received", { description: "Honda Activa 6G, Pearl White, for 2 bookings that need a vehicle.", action: { label: "Block now", onClick: () => {} } })}>
            Notification
          </Button>
        </Swatch>
        <Swatch title="Loading">
          <Spinner label="Loading" />
          <Text variant="small" tone="muted">Spinner</Text>
          <div className="flex w-full flex-col gap-2 pt-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </Swatch>
      </div>
      <Card>
        <EmptyState
          icon={CalendarCheck}
          title="No follow-ups due today"
          description="New enquiries and services that are due will show up here."
          action={<Button variant="outline" size="sm">View upcoming</Button>}
        />
      </Card>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <StatCard label="Vehicles in stock" value="38" delta="+6 this week" trend="up" />
        <StatCard label="Follow-ups due today" value="12" delta="4 overdue" trend="down" />
        <StatCard label="Bookings needing a vehicle" value="5" delta="2 can be blocked now" />
        <StatCard label="Services due this week" value="21" delta="7 overdue" trend="down" />
      </div>
    </Section>
  );
}
