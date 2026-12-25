import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS } from "@/domain/statuses";

/*
 * Every status in the DealerDesk workflow (docs/WORKFLOW.md), with its word and colour.
 * Usage: <StatusBadge type="booking" status="needs_vehicle" />
 * Words come from the domain layer (src/domain/statuses.js); colours live here.
 */
const TONES = {
  vehicle: {
    in_stock: ["In stock", "success"],
    blocked: ["Booked", "warning"],
    retailed: ["Retailed", "info"],
    returned_to_vendor: ["Returned to vendor", "neutral"],
  },
  enquiry: {
    open: ["Open", "info"],
    booked: ["Booked", "success"],
    lost: ["Lost", "neutral"],
    cancelled: ["Booking cancelled", "neutral"],
    retailed: ["Retailed", "success"],
  },
  booking: {
    needs_vehicle: ["Needs vehicle", "warning"],
    vehicle_blocked: ["Vehicle booked", "info"],
    retailed: ["Retailed", "success"],
    cancelled: ["Cancelled", "neutral"],
    returned: ["Returned", "neutral"],
  },
  sale: {
    active: ["Sold", "success"],
    returned: ["Returned", "neutral"],
  },
  paperwork: {
    insurance_pending: ["Insurance pending", "warning"],
    registration_pending: ["Registration pending", "warning"],
    complete: ["Paperwork complete", "success"],
  },
  service: {
    upcoming: ["Upcoming", "neutral"],
    due: ["Due", "warning"],
    overdue: ["Overdue", "destructive"],
    in_workshop: ["In the workshop", "info"],
    done: ["Done", "success"],
    skipped: ["Skipped", "neutral"],
    cancelled: ["Cancelled (bike returned)", "neutral"],
  },
  subscription: {
    trial: ["Trial", "info"],
    active: ["Active", "success"],
    expiring: ["Expiring", "warning"],
    grace: ["Grace period", "warning"],
    suspended: ["Suspended", "destructive"],
  },
  user: {
    active: ["Active", "success"],
    disabled: ["Disabled", "neutral"],
  },
  listEntry: {
    active: ["Active", "success"],
    hidden: ["Hidden", "neutral"],
  },
};

/** [label, badge variant] for every status, e.g. STATUSES.booking.needs_vehicle → ["Needs vehicle", "warning"] */
export const STATUSES = Object.fromEntries(
  Object.entries(TONES).map(([type, map]) => [
    type,
    Object.fromEntries(Object.entries(map).map(([status, [, tone]]) => [status, [STATUS_LABELS[type][status], tone]])),
  ])
);

function StatusBadge({ type, status, className }) {
  const entry = STATUSES[type]?.[status];
  if (!entry) return <Badge className={className}>{status}</Badge>;
  const [label, variant] = entry;
  return (
    <Badge variant={variant} dot className={className}>
      {label}
    </Badge>
  );
}

export { StatusBadge };
