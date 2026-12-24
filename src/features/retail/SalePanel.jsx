import * as React from "react";
import { Phone, ShieldCheck, FileBadge, Undo2, ChevronRight, Pencil, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Heading, Mono, Text } from "@/components/ui/typography";
import { StatusBadge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useCan } from "@/app/use-can";
import { formatDate } from "@/lib/dates";
import { useLastDefined } from "@/lib/use-last-defined";
import { useRetailServices } from "./queries";
import { formatAadhaar, detailsMissing } from "@/domain/customer-details";
import { InsuranceDialog, RegistrationDialog, CustomerReturnDialog, SaleDetailsDialog } from "./SaleDialogs";
import { formatMobile } from "@/lib/utils";
import { MoneySection } from "@/features/accounts/MoneySection";
import { MoneyDialogs } from "@/features/accounts/MoneyDialogs";

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-3 border-b py-2.5 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** The sale's services. onOpenService is null for logins without the service call list: the rows are then plain. */
function Services({ saleId, open, onOpenService }) {
  const { data: services = [], isLoading } = useRetailServices(open ? saleId : null);
  if (isLoading) return <Skeleton className="h-16 w-full" />;
  if (!services.length) return <Text variant="small" tone="muted">No service schedule for this model.</Text>;
  return (
    <ul className="rounded-md border">
      {services.map((s) => {
        const content = (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-medium">{s.name} <span className="font-normal text-muted-foreground">· {s.serviceType === "free" ? "Free" : "Paid"}</span></span>
              <span className="text-xs text-muted-foreground">
                {s.outcome === "done" ? `Done ${formatDate(s.doneOn)}` : `Due ${formatDate(s.dueOn)}`}
                {s.dueAfterKm ? ` or ${s.dueAfterKm.toLocaleString("en-IN")} km` : ""}
              </span>
            </span>
            <StatusBadge type="service" status={s.status} />
          </>
        );
        return (
          <li key={s.id} className="border-b last:border-b-0">
            {onOpenService ? (
              <button
                type="button"
                onClick={() => onOpenService(s.id)}
                className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                {content}
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ) : (
              <div className="flex items-center gap-3 px-3 py-2.5">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Customer details (kept on the customer) and the sale's nominee and RTO code. */
function SaleDetails({ sale, canEdit, onEdit }) {
  const c = sale.customer ?? {};
  const missing = detailsMissing(sale);
  return (
    <section aria-labelledby="sale-details" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <Heading level={3} id="sale-details">Customer and nominee</Heading>
        {canEdit && !missing && (
          <Button variant="outline" onClick={onEdit}>
            <Pencil aria-hidden="true" />
            Edit details
          </Button>
        )}
      </div>
      {missing ? (
        <div className="flex flex-col items-start gap-3 rounded-md border border-dashed px-3 py-3">
          <Text variant="small" tone="muted">
            Details missing. This sale was recorded before address, Aadhaar, nominee and RTO code were taken.
          </Text>
          {canEdit && (
            <Button variant="outline" onClick={onEdit}>
              <Plus aria-hidden="true" />
              Add details
            </Button>
          )}
        </div>
      ) : (
        <dl className="rounded-md border px-3">
          <Row label="Address">
            <span className="whitespace-pre-line">{c.address}</span>
            {c.pincode && <> · {c.pincode}</>}
          </Row>
          <Row label="Guardian">{c.guardianRelation} {c.guardianName}</Row>
          <Row label="Date of birth">{formatDate(c.dob)}</Row>
          <Row label="Aadhaar no."><Mono>{formatAadhaar(c.aadhaar)}</Mono></Row>
          <Row label="PAN">{c.pan ? <Mono>{c.pan}</Mono> : <span className="text-muted-foreground">Not given</span>}</Row>
          <Row label="Secondary mobile">
            {c.altMobile ? (
              <a href={`tel:+91${c.altMobile}`} className="inline-flex items-center gap-1 text-brand-orange-deep underline-offset-4 hover:underline">
                <Phone aria-hidden="true" className="size-3.5" />{formatMobile(c.altMobile)}
              </a>
            ) : <span className="text-muted-foreground">Not given</span>}
          </Row>
          <Row label="Nominee">{sale.nomineeName} · {sale.nomineeRelation} · born {formatDate(sale.nomineeDob)}</Row>
          <Row label="RTO office"><Mono>{sale.rtoCode}</Mono></Row>
        </dl>
      )}
    </section>
  );
}

/** One sale: vehicle, invoice, price and payments, paperwork and services. Paperwork in order: insurance, then registration. */
export function SalePanel({ saleId, onClose, sales }) {
  const { can, canDo } = useCan();
  const navigate = useNavigate();
  const [action, setAction] = React.useState(null); // insurance | registration | return | details
  const [money, setMoney] = React.useState(null); // a money form, see MoneyDialogs
  const current = sales.find((r) => r.id === saleId);
  const s = useLastDefined(current);
  if (!s) return null;
  const active = s.status === "active";
  const canPaperwork = canDo("paperwork");
  const canReturn = canDo("settings");
  const step = active && canPaperwork && s.paperworkStatus !== "complete";
  const closeAction = (o) => !o && setAction(null);

  return (
    <>
      <Sheet open={Boolean(current) && !action && !money} onOpenChange={(o) => !o && onClose()}>
        <SheetContent size="lg">
          <SheetHeader>
            <SheetTitle>{s.modelName} · {s.variantName}</SheetTitle>
            <SheetDescription>{s.colour} · sold to {s.customerName}</SheetDescription>
            <div className="mt-1 flex flex-wrap gap-2">
              <StatusBadge type="sale" status={s.status} />
              {active && <StatusBadge type="paperwork" status={s.paperworkStatus} />}
            </div>
          </SheetHeader>
          <SheetBody className="flex flex-col gap-6">
            <dl>
              <Row label="Customer">
                {s.customerName}
                <a href={`tel:+91${s.customerMobile}`} className="ml-2 inline-flex items-center gap-1 text-brand-orange-deep underline-offset-4 hover:underline">
                  <Phone aria-hidden="true" className="size-3.5" />{formatMobile(s.customerMobile)}
                </a>
              </Row>
              <Row label="Chassis no."><Mono>{s.chassisNo}</Mono></Row>
              <Row label="Engine no."><Mono>{s.engineNo}</Mono></Row>
              <Row label="Invoice"><Mono>{s.invoiceNo}</Mono> · {formatDate(s.retailDate)}</Row>
              <Row label="Payment">{s.paymentMethod === "finance" ? `Finance · ${s.financierName}` : "Cash"}</Row>
              {s.staffName && <Row label="Handled by">{s.staffName}</Row>}
            </dl>

            <MoneySection bookingId={s.bookingId} sale={s} onAction={setMoney} />

            <SaleDetails sale={s} canEdit={active && canDo("sale_details")} onEdit={() => setAction("details")} />

            <section aria-labelledby="sale-paperwork" className="flex flex-col gap-2">
              <Heading level={3} id="sale-paperwork">Paperwork</Heading>
              <dl className="rounded-md border px-3">
                <Row label="Insurance">
                  {s.insurer ? <>{s.insurer} · policy <Mono>{s.policyNo}</Mono> · from {formatDate(s.insuranceStart)}</> : <span className="text-muted-foreground">{active ? "Not saved yet" : "Not saved"}</span>}
                </Row>
                <Row label="Registration">
                  {s.registrationNo ? <Mono>{s.registrationNo}</Mono> : <span className="text-muted-foreground">{!active ? "Not saved" : s.insurer ? "Not saved yet" : "After insurance"}</span>}
                </Row>
              </dl>
            </section>

            <section aria-labelledby="sale-services" className="flex flex-col gap-2">
              <Heading level={3} id="sale-services">Service schedule</Heading>
              <Services saleId={s.id} open={Boolean(current)} onOpenService={can("service_calls") ? (id) => { onClose(); navigate(`/services?open=${id}`); } : null} />
            </section>

            {!active && (
              <Text variant="small" className="rounded-md bg-muted px-3 py-2">
                Returned by the customer on {formatDate(s.returnedOn)}: {s.returnReason}
              </Text>
            )}
          </SheetBody>
          {active && (canReturn || step) && (
            <SheetFooter className="sm:justify-between">
              {canReturn ? (
                <Button variant="ghost" className="text-destructive" onClick={() => setAction("return")}>
                  <Undo2 aria-hidden="true" />
                  Return from customer
                </Button>
              ) : <span />}
              {step && s.paperworkStatus === "insurance_pending" && (
                <Button onClick={() => setAction("insurance")}>
                  <ShieldCheck aria-hidden="true" />
                  Save insurance
                </Button>
              )}
              {step && s.paperworkStatus === "registration_pending" && (
                <Button onClick={() => setAction("registration")}>
                  <FileBadge aria-hidden="true" />
                  Save registration
                </Button>
              )}
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
      <MoneyDialogs action={money} onClose={() => setMoney(null)} />
      <InsuranceDialog open={action === "insurance"} onOpenChange={closeAction} sale={s} />
      <RegistrationDialog open={action === "registration"} onOpenChange={closeAction} sale={s} />
      <CustomerReturnDialog open={action === "return"} onOpenChange={closeAction} sale={s} />
      <SaleDetailsDialog open={action === "details"} onOpenChange={closeAction} sale={s} sales={sales} />
    </>
  );
}

