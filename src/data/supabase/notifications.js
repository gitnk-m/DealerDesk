import { supabase } from "./client";
import { run } from "./run";

export const notifications = {
  /** The signed-in user's latest notifications, newest first. */
  list: () =>
    run(supabase.from("notifications").select("id, kind, title, body, entity_type, entity_id, read_at, created_at")
      .order("created_at", { ascending: false }).limit(50)),

  /** Put today's reminders in my bell. Only the first call of the day does anything. Returns how many were added. */
  makeReminders: () => run(supabase.rpc("make_my_reminders")),

  markRead: (ids) => run(supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids).is("read_at", null)),
};
