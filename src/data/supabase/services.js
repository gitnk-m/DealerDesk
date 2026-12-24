import { supabase } from "./client";
import { run } from "./run";

export const services = {
  /**
   * Every service of the dealership, by due date, with its status (upcoming / due / overdue / done /
   * skipped / cancelled), the customer, the bike, and the last call and which login made it.
   */
  list: () => run(supabase.rpc("service_list")),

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
