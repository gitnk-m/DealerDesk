import { Badge } from "@/components/ui/badge";

/*
 * Every status in the DealerDesk workflow (docs/WORKFLOW.md), with its word and colour.
 * Usage: <StatusBadge type="booking" status="needs_vehicle" />
 * The labels will move to the domain layer (src/domain) during app development.
 */
export const STATUSES = {
  vehicle: {
    in_stock: ["In stock", "success"],
    blocked: ["Blocked", "warning"],
    retailed: ["Retailed", "info"],
  },
  enquiry: {
    open: ["Open", "info"],
    booked: ["Booked", "success"],
    lost: ["Lost", "neutral"],
  },
  booking: {
    needs_vehicle: ["Needs vehicle", "warning"],
    vehicle_blocked: ["Vehicle blocked", "info"],
    retailed: ["Retailed", "success"],
    cancelled: ["Cancelled", "neutral"],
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
    done: ["Done", "success"],
    skipped: ["Skipped", "neutral"],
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
};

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
