import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { data } from "@/data";

export const activityKeys = {
  list: (q) => ["activity", "list", q],
  recent: (dealerId) => ["activity", "recent", dealerId],
};

/** The log for a date range (and, for Master, one dealer), loaded 200 at a time with "Show older entries". */
export const useActivity = ({ from, to, dealerId }) =>
  useInfiniteQuery({
    queryKey: activityKeys.list({ from, to, dealerId }),
    queryFn: ({ pageParam }) => data.activity.list({ from, to, dealerId, before: pageParam }),
    initialPageParam: null,
    getNextPageParam: (last) => (last.hasMore ? last.entries[last.entries.length - 1].id : undefined),
  });

/** The latest entries for one dealer (Master's dealer page). */
export const useRecentActivity = (dealerId) =>
  useQuery({
    queryKey: activityKeys.recent(dealerId),
    queryFn: () => data.activity.list({ dealerId }),
    enabled: Boolean(dealerId),
  });

// Kinds group the actions for the Kind filter and badge.
export const KINDS = {
  sales: { label: "Sales", tone: "success" },
  money: { label: "Money", tone: "warning" },
  bookings: { label: "Bookings", tone: "info" },
  stock: { label: "Stock", tone: "warning" },
  services: { label: "Services", tone: "info" },
  workshop: { label: "Workshop", tone: "info" },
  parts: { label: "Spare parts", tone: "warning" },
  people: { label: "Logins", tone: "neutral" },
  settings: { label: "Settings", tone: "neutral" },
  dealerdesk: { label: "DealerDesk", tone: "destructive" },
  other: { label: "Other", tone: "neutral" },
};

const ACTIONS = {
  enquiry_lost: { kind: "sales", label: "Enquiry lost" },
  retailed: { kind: "sales", label: "Retailed" },
  insurance_saved: { kind: "sales", label: "Insurance saved" },
  registration_saved: { kind: "sales", label: "Registration saved" },
  sale_details_saved: { kind: "sales", label: "Sale details saved" },
  retail_returned: { kind: "sales", label: "Bike returned" },
  payment_recorded: { kind: "money", label: "Payment received" },
  payment_cancelled: { kind: "money", label: "Receipt or refund cancelled" },
  refund_recorded: { kind: "money", label: "Refund paid" },
  amount_kept: { kind: "money", label: "Amount kept" },
  receipt_numbers_changed: { kind: "money", label: "Receipt numbers setting" },
  sale_amounts_saved: { kind: "money", label: "Sale amounts added" },
  sale_amounts_changed: { kind: "money", label: "Sale amounts changed" },
  booking_created: { kind: "bookings", label: "Booking made" },
  booking_cancelled: { kind: "bookings", label: "Booking cancelled" },
  vehicle_blocked: { kind: "bookings", label: "Bike blocked" },
  vehicle_released: { kind: "bookings", label: "Bike released" },
  vehicle_removed: { kind: "stock", label: "Bike removed" },
  vehicle_returned_to_vendor: { kind: "stock", label: "Returned to vendor" },
  service_done: { kind: "services", label: "Service done" },
  service_skipped: { kind: "services", label: "Service skipped" },
  job_card_opened: { kind: "workshop", label: "Job card opened" },
  job_card_delivered: { kind: "workshop", label: "Job card delivered" },
  job_card_cancelled: { kind: "workshop", label: "Job card cancelled" },
  job_card_reopened: { kind: "workshop", label: "Job card reopened" },
  part_added: { kind: "parts", label: "Part added" },
  part_price_changed: { kind: "parts", label: "Part price changed" },
  part_hidden: { kind: "parts", label: "Part hidden" },
  part_shown: { kind: "parts", label: "Part back on the list" },
  parts_received: { kind: "parts", label: "Parts received" },
  parts_receipt_cancelled: { kind: "parts", label: "Parts receipt cancelled" },
  part_stock_adjusted: { kind: "parts", label: "Stock adjusted" },
  parts_sold: { kind: "parts", label: "Parts sold" },
  parts_returned: { kind: "parts", label: "Parts returned" },
  bill_numbers_changed: { kind: "parts", label: "Bill numbers setting" },
  user_added: { kind: "people", label: "Login added" },
  user_enabled: { kind: "people", label: "Login turned on" },
  user_disabled: { kind: "people", label: "Login turned off" },
  password_reset: { kind: "people", label: "Password reset" },
  customer_moved: { kind: "people", label: "Customer moved" },
  master_created: { kind: "people", label: "Master set up" },
  model_created: { kind: "settings", label: "Model added" },
  service_schedule_changed: { kind: "settings", label: "Service schedule changed" },
  service_reminder_changed: { kind: "settings", label: "Service reminder changed" },
  dealer_created: { kind: "settings", label: "Dealer created" },
  subscription_changed: { kind: "settings", label: "Subscription changed" },
  master_access: { kind: "dealerdesk", label: "DealerDesk opened the data" },
};

export const actionInfo = (action) => ACTIONS[action] ?? { kind: "other", label: "Other" };
export const kindOf = (e) => actionInfo(e.action).kind;

/** Where an entry leads, or null. Master only goes to the dealer's page; staff go to the record. */
export function entryLink(e, role) {
  if (role === "master") return e.dealerId ? `/master/dealers/${e.dealerId}` : null;
  const id = e.entityId;
  switch (e.entityType) {
    case "enquiry": return id && `/enquiries?open=${id}`;
    case "booking": return id && `/bookings?open=${id}`;
    case "retail": return id && `/bookings?sale=${id}`;
    case "vehicle_service": return id && `/services?open=${id}`;
    case "customer": return id && `/customers?open=${id}`;
    case "vehicle": return id && `/stock?open=${id}`;
    case "part": return id && `/parts?open=${id}`;
    case "part_receipt": return id && `/parts?tab=receipts&receipt=${id}`;
    case "part_bill": return id && `/parts-sales?open=${id}`;
    case "job_card": return id && `/workshop?open=${id}`;
    case "model": return "/catalogue";
    case "profile": return "/logins";
    case "dealer": return { service_reminder_changed: "/services", receipt_numbers_changed: "/accounts", bill_numbers_changed: "/parts-sales" }[e.action] ?? null;
    default: return null;
  }
}
