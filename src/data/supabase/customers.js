import { supabase } from "./client";
import { run } from "./run";

export const customers = {
  /** Customers owned by one person (Admin sees everyone's). */
  listByOwner: (ownerId) =>
    run(supabase.from("customers").select("id, name, mobile").eq("owner_id", ownerId).is("deleted_at", null).order("name")),

  /** Admin only. Moves the customer with all their enquiries, bookings, retails and services. Logged. */
  move: (customerId, toOwnerId, reason) =>
    run(supabase.rpc("move_customer", { p_customer_id: customerId, p_to_owner_id: toOwnerId, p_reason: reason })),

  /** Admin only. Moves every customer of one person; returns how many moved. */
  moveAll: (fromOwnerId, toOwnerId, reason) =>
    run(supabase.rpc("move_all_customers", { p_from_owner_id: fromOwnerId, p_to_owner_id: toOwnerId, p_reason: reason })),
};
