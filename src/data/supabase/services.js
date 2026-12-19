import { supabase } from "./client";
import { run } from "./run";

// vehicle_services_view adds the status (upcoming / due / overdue / done / skipped / cancelled),
// worked out from today and the dealer's reminder window.
const SELECT = `id, retail_id, vehicle_id, customer_id, owner_id, seq, name, service_type, due_on, due_after_km,
  outcome, done_on, km_reading, skip_reason, next_follow_up_on, status, created_at,
  customer:customers(name, mobile),
  owner:profiles(full_name),
  retail:retails(invoice_no, retail_date, registration_no, status),
  vehicle:vehicles(chassis_no, colour, variant:variants(name, model:models(name, manufacturer:manufacturers(name))))`;

const flat = ({ customer, owner, retail, vehicle, ...s }) => ({
  ...s,
  customerName: customer?.name ?? "",
  customerMobile: customer?.mobile ?? "",
  ownerName: owner?.fullName ?? "",
  invoiceNo: retail?.invoiceNo ?? "",
  retailDate: retail?.retailDate ?? null,
  registrationNo: retail?.registrationNo ?? null,
  saleStatus: retail?.status ?? null,
  chassisNo: vehicle?.chassisNo ?? "",
  colour: vehicle?.colour ?? "",
  modelName: vehicle?.variant?.model ? `${vehicle.variant.model.manufacturer?.name ?? ""} ${vehicle.variant.model.name}`.trim() : "",
  variantName: vehicle?.variant?.name ?? "",
});

export const services = {
  /** Services the user may see (an executive: their own customers'; an admin: everyone's), by due date. */
  async list() {
    const rows = await run(
      supabase.from("vehicle_services_view").select(SELECT).is("deleted_at", null).order("due_on").order("seq")
    );
    return rows.map(flat);
  },

  /** The call log of one service, newest first. */
  followUps: (serviceId) =>
    run(
      supabase.from("follow_ups").select("id, outcome, note, next_follow_up_on, created_at")
        .eq("service_id", serviceId).order("created_at", { ascending: false })
    ),

  /**
   * Log a call. outcome "follow_up" needs nextFollowUpOn; "done" needs doneOn (kmReading optional);
   * "skipped" needs skipReason. Done and skipped close the service.
   */
  logFollowUp: (serviceId, { note, outcome, nextFollowUpOn = null, doneOn = null, kmReading = null, skipReason = null }) =>
    run(
      supabase.rpc("log_service_follow_up", {
        p_service_id: serviceId,
        p_note: note,
        p_outcome: outcome,
        p_next_follow_up_on: nextFollowUpOn,
        p_done_on: doneOn,
        p_km_reading: kmReading,
        p_skip_reason: skipReason,
      })
    ),

  /** How many days before the due date a service becomes Due. */
  async reminderDays(dealerId) {
    const row = await run(supabase.from("dealers").select("service_reminder_days").eq("id", dealerId).maybeSingle());
    return row?.serviceReminderDays ?? 7;
  },

  /** Admin only: 0 to 60 days. */
  setReminderDays: (days) => run(supabase.rpc("set_service_reminder_days", { p_days: days })),
};
