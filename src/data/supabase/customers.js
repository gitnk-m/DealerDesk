import { supabase } from "./client";
import { run } from "./run";
import { DataError } from "@/data/errors";

const flat = ({ owner, ...c }) => ({ ...c, ownerName: owner?.fullName ?? "" });

export const customers = {
  /** Customers the user may see (an executive: their own; an admin: everyone's), by name. */
  async list() {
    const rows = await run(
      supabase.from("customers").select("id, owner_id, name, mobile, address, notes, pincode, guardian_relation, guardian_name, dob, aadhaar, pan, alt_mobile, created_at, version, owner:profiles(full_name)")
        .is("deleted_at", null).order("name")
    );
    return rows.map(flat);
  },

  /** Customers owned by one person (Admin sees everyone's). */
  listByOwner: (ownerId) =>
    run(supabase.from("customers").select("id, name, mobile").eq("owner_id", ownerId).is("deleted_at", null).order("name")),

  /** Owner or admin: change name, mobile, address, notes and the details taken at retail (all optional here). */
  async update(id, version, { name, mobile, address, notes, pincode, guardianRelation, guardianName, dob, aadhaar, pan, altMobile }) {
    let rows;
    try {
      rows = await run(
        supabase.from("customers").update({
          name, mobile, address: address || null, notes: notes || null,
          pincode: pincode || null, guardian_relation: guardianRelation || null, guardian_name: guardianName || null,
          dob: dob || null, aadhaar: aadhaar || null, pan: pan || null, alt_mobile: altMobile || null,
        })
          .eq("id", id).eq("version", version).select("id")
      );
    } catch (e) {
      if (e?.code === "23505") throw new DataError("Another customer already has this mobile number.", { code: "duplicate" });
      throw e;
    }
    if (!rows?.length) throw new DataError("This customer was changed by someone else. Close this and try again.", { code: "conflict" });
  },

  /** Admin only. Moves the customer with all their enquiries, bookings, retails and services. Logged. */
  move: (customerId, toOwnerId, reason) =>
    run(supabase.rpc("move_customer", { p_customer_id: customerId, p_to_owner_id: toOwnerId, p_reason: reason })),

  /** Admin only. Moves every customer of one person; returns how many moved. */
  moveAll: (fromOwnerId, toOwnerId, reason) =>
    run(supabase.rpc("move_all_customers", { p_from_owner_id: fromOwnerId, p_to_owner_id: toOwnerId, p_reason: reason })),
};
