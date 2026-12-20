import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "./client";
import { run } from "./run";
import { DataError, toDataError } from "@/data/errors";
import { toCamel } from "@/data/mappers";

/** Call a server function; its { error } message becomes the DataError shown to the user. */
async function invoke(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const reply = await error.context.json().catch(() => null);
      if (reply?.error) throw new DataError(reply.error, { code: String(error.context.status) });
      if (error.context.status === 404) throw new DataError("This isn't set up on the server yet. Contact Trulle Tech.", { code: "404" });
    }
    throw toDataError(error);
  }
  return toCamel(data);
}

const COLUMNS = "id, dealer_id, role, full_name, email, mobile, active, created_at";

export const users = {
  /** Logins of one dealer: admins first, then executives, by name. */
  async listForDealer(dealerId) {
    const rows = await run(
      supabase.from("profiles").select(COLUMNS).eq("dealer_id", dealerId).is("deleted_at", null).order("full_name")
    );
    const rank = { admin: 0, executive: 1 };
    return rows.sort((a, b) => rank[a.role] - rank[b.role]);
  },

  /** Admin: own dealership's logins with customer counts. Master: pass a dealerId. */
  listWithCounts: (dealerId) => run(supabase.rpc("user_list", dealerId ? { p_dealer_id: dealerId } : {})),

  /** Disable or re-enable a login. Refused for your own login, over the executive limit, or while they still own customers. */
  async setActive(id, active) {
    const rows = await run(supabase.from("profiles").update({ active }).eq("id", id).select("id, active"));
    if (!rows?.length) throw new DataError("You can't change this login.", { code: "42501" });
    return rows[0];
  },

  /**
   * Create a login. Master passes dealerId (creates an Admin); an Admin leaves it out (creates an Executive).
   * Runs on the server (create-user function), which checks the caller's role and the executive limit.
   */
  create: ({ dealerId, fullName, email, password, mobile }) =>
    invoke("create-user", { dealerId, fullName, email, password, mobile: mobile || undefined }),

  /**
   * Set a new temporary password for someone else (Admin: their executives; Master: dealer admins).
   * Runs on the server (reset-password function), which checks who may reset whom and logs it.
   */
  resetPassword: (userId, password) => invoke("reset-password", { userId, password }),
};
