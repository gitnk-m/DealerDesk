import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "./client";
import { run } from "./run";
import { DataError, toDataError } from "@/data/errors";
import { toCamel } from "@/data/mappers";
import { ROLE_ORDER } from "@/domain/constants";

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
  /** Logins of one dealer, in role order, by name. */
  async listForDealer(dealerId) {
    const rows = await run(
      supabase.from("profiles").select(COLUMNS).eq("dealer_id", dealerId).is("deleted_at", null).order("full_name")
    );
    const rank = (u) => ROLE_ORDER.indexOf(u.role) + (u.active ? 0 : ROLE_ORDER.length);
    return rows.sort((a, b) => rank(a) - rank(b));
  },

  /** Admin: own dealership's logins, in role order, active first. */
  list: () => run(supabase.rpc("user_list")),

  /** Disable or re-enable a login. Refused for your own login, or if that role already has an active one. */
  async setActive(id, active) {
    const rows = await run(supabase.from("profiles").update({ active }).eq("id", id).select("id, active"));
    if (!rows?.length) throw new DataError("You can't change this login.", { code: "42501" });
    return rows[0];
  },

  /**
   * Create a login. Master passes dealerId (creates the Admin); an Admin passes role (sale, service or backoffice).
   * Runs on the server (create-user function), which checks the caller's role and that the role is free.
   */
  create: ({ dealerId, role, fullName, email, password, mobile }) =>
    invoke("create-user", { dealerId, role, fullName, email, password, mobile: mobile || undefined }),

  /**
   * Set a new temporary password for someone else (Admin: their other logins; Master: dealer admins).
   * Runs on the server (reset-password function), which checks who may reset whom and logs it.
   */
  resetPassword: (userId, password) => invoke("reset-password", { userId, password }),
};
