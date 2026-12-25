import { Phone, Pencil, Plus, ChevronRight } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Heading, Mono, Text } from "@/components/ui/typography";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/dates";
import { DueLabel } from "@/features/enquiries/DueLabel";
import { formatAadhaar } from "@/domain/customer-details";
import { formatMobile } from "@/lib/utils";
import { ServiceHistory } from "@/features/services/ServiceHistory";

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 border-b py-2.5 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** A customer with all their enquiries. */
export function CustomerSheet({ open, onOpenChange, customer, enquiries, sales = [], canWrite, onEdit, onNewEnquiry, onOpenEnquiry, onOpenSale }) {
  if (!customer) return null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size="lg">
        <SheetHeader>
          <SheetTitle>{customer.name}</SheetTitle>
          <SheetDescription>Customer since {formatDate(customer.createdAt?.slice(0, 10))}</SheetDescription>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          <dl>
            <Row label="Mobile">
              <a href={`tel:+91${customer.mobile}`} className="inline-flex items-center gap-1.5 font-medium text-brand-orange-deep underline-offset-4 hover:underline">
                <Phone aria-hidden="true" className="size-3.5" />
                {formatMobile(customer.mobile)}
              </a>
            </Row>
            {customer.altMobile && (
              <Row label="Secondary mobile">
                <a href={`tel:+91${customer.altMobile}`} className="inline-flex items-center gap-1.5 text-brand-orange-deep underline-offset-4 hover:underline">
                  <Phone aria-hidden="true" className="size-3.5" />
                  {formatMobile(customer.altMobile)}
                </a>
              </Row>
            )}
            {(customer.address || customer.pincode) && (
              <Row label="Address">
                <span className="whitespace-pre-line">{customer.address}</span>
                {customer.pincode && <>{customer.address ? " · " : ""}{customer.pincode}</>}
              </Row>
            )}
            {customer.guardianName && <Row label="Guardian">{customer.guardianRelation} {customer.guardianName}</Row>}
            {customer.dob && <Row label="Date of birth">{formatDate(customer.dob)}</Row>}
            {customer.aadhaar && <Row label="Aadhaar no."><Mono>{formatAadhaar(customer.aadhaar)}</Mono></Row>}
            {customer.pan && <Row label="PAN"><Mono>{customer.pan}</Mono></Row>}
            {customer.notes && <Row label="Notes"><span className="whitespace-pre-line">{customer.notes}</span></Row>}
          </dl>
          {sales.length > 0 && (
            <section aria-labelledby="customer-vehicles" className="flex flex-col gap-2">
              <Heading level={3} id="customer-vehicles">Vehicles</Heading>
              <ul className="rounded-md border">
                {sales.map((r) => (
                  <li key={r.id} className="border-b last:border-b-0">
                    <button
                      type="button"
                      onClick={() => onOpenSale(r.id)}
                      className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-sm font-medium">{r.modelName} · {r.variantName} · {r.colour}</span>
                        <span className="text-xs text-muted-foreground">
                          <span className="font-mono">{r.registrationNo || r.chassisNo}</span>
                          {r.status === "returned" ? ` · Returned on ${formatDate(r.returnedOn)}` : ` · Bought ${formatDate(r.retailDate)}`}
                        </span>
                      </span>
                      {r.status === "active" ? <StatusBadge type="paperwork" status={r.paperworkStatus} /> : <StatusBadge type="sale" status="returned" />}
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ServiceHistory customerId={customer.id} />
          <section aria-labelledby="customer-enquiries" className="flex flex-col gap-2">
            <Heading level={3} id="customer-enquiries">Enquiries ({enquiries.length})</Heading>
            {enquiries.length === 0 ? (
              <Text variant="small" tone="muted">No enquiries yet.</Text>
            ) : (
              <ul className="rounded-md border">
                {enquiries.map((e) => (
                  <li key={e.id} className="border-b last:border-b-0">
                    <button
                      type="button"
                      onClick={() => onOpenEnquiry(e.id)}
                      className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-sm font-medium">{[e.modelName, e.variantName, e.colour].filter(Boolean).join(" · ")}</span>
                        <span className="text-xs text-muted-foreground">Added {formatDate(e.createdAt?.slice(0, 10))}</span>
                        <DueLabel enquiry={e} />
                      </span>
                      <StatusBadge type="enquiry" status={e.status} />
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </SheetBody>
        {canWrite && (
          <SheetFooter>
            <Button variant="outline" onClick={onEdit}>
              <Pencil aria-hidden="true" />
              Edit details
            </Button>
            <Button onClick={onNewEnquiry}>
              <Plus aria-hidden="true" />
              New enquiry
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
