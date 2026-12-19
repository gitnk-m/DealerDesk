// Every status in the workflow (docs/WORKFLOW.md) and its word on screen.
// Values match the database exactly.

export const STATUS_LABELS = Object.freeze({
  vehicle: { in_stock: "In stock", blocked: "Blocked", retailed: "Retailed", returned_to_vendor: "Returned to vendor" },
  enquiry: { open: "Open", booked: "Booked", lost: "Lost" },
  booking: { needs_vehicle: "Needs vehicle", vehicle_blocked: "Vehicle blocked", retailed: "Retailed", cancelled: "Cancelled" },
  paperwork: { insurance_pending: "Insurance pending", registration_pending: "Registration pending", complete: "Paperwork complete" },
  service: { upcoming: "Upcoming", due: "Due", overdue: "Overdue", done: "Done", skipped: "Skipped" },
  subscription: { trial: "Trial", active: "Active", expiring: "Expiring", grace: "Grace period", suspended: "Suspended" },
  user: { active: "Active", disabled: "Disabled" },
  listEntry: { active: "Active", hidden: "Hidden" },
  payment: { cash: "Cash", finance: "Finance" },
  source: { walk_in: "Walk-in", phone: "Phone", referral: "Referral", other: "Other" },
});

export const statusLabel = (type, status) => STATUS_LABELS[type]?.[status] ?? status;
