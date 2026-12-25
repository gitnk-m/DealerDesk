import { supabase } from "./client";
import { run } from "./run";

export const services = {
  /**
   * Every service of the dealership, by due date, with its status (upcoming / due / overdue /
   * in_workshop / done / skipped / cancelled), the customer, the bike, the last call and which login made it, and its job card.
   */
  list: () => run(supabase.rpc("service_list")),

  /** The open scheduled services of a bike sold here, by due date. */
  openForBike: (vehicleId) =>
    run(
      supabase.from("vehicle_services_view").select("id, name, service_type, due_on, due_after_km, status")
        .eq("vehicle_id", vehicleId).is("outcome", null).is("deleted_at", null).order("due_on").order("seq")
    ),

  /** Everything that happened to one bike ({ vehicleId }) or to a customer's bikes ({ customerId }), newest first. */
  history: ({ vehicleId = null, customerId = null }) => run(supabase.rpc("service_history", { p_vehicle_id: vehicleId, p_customer_id: customerId })),

  /** The call log of one service, newest first. */
  followUps: (serviceId) =>
    run(
      supabase.from("follow_ups").select("id, outcome, note, next_follow_up_on, created_at, created_by_role")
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
