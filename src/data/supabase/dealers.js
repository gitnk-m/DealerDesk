import { supabase } from "./client";
import { run } from "./run";
import { toSnake } from "@/data/mappers";
import { DataError } from "@/data/errors";

const COLUMNS =
  "id, name, city, phone, email, is_trial, subscription_start, subscription_end, service_reminder_days, suspended, workshop_parts, notes, created_at, version";

// Fields the app may write. Anything else in the input is ignored.
const EDITABLE = ["name", "city", "phone", "email", "isTrial", "subscriptionStart", "subscriptionEnd",
  "serviceReminderDays", "suspended", "workshopParts", "notes"];
const pick = (input) => toSnake(Object.fromEntries(EDITABLE.filter((k) => k in input).map((k) => [k, input[k]])));

export const dealers = {
  /** Master only: every dealer with its subscription status and the roles that have an active login. */
  async list() {
    return run(supabase.rpc("master_dealer_list"));
  },

  /** One dealer with its subscription status, or null if it isn't visible. */
  async get(id) {
    const dealer = await run(supabase.from("dealers").select(COLUMNS).eq("id", id).is("deleted_at", null).maybeSingle());
    if (!dealer) return null;
    const status = await run(supabase.rpc("subscription_status", { p_dealer_id: id }));
    return { ...dealer, status };
  },

  async create(input) {
    return run(supabase.from("dealers").insert(pick(input)).select(COLUMNS).single());
  },

  /** Saves only if nobody changed the dealer since `version` was read. */
  async update(id, version, changes) {
    const rows = await run(supabase.from("dealers").update(pick(changes)).eq("id", id).eq("version", version).select(COLUMNS));
    if (!rows?.length) {
      throw new DataError("This dealer was changed by someone else. Close this and try again.", { code: "conflict" });
    }
    return rows[0];
  },

  /** Master only: record in the activity log that DealerDesk opened this dealer's data. */
  async recordMasterVisit(id) {
    await run(supabase.rpc("master_open_dealer", { p_dealer_id: id }));
  },
};
