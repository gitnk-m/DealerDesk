import { supabase } from "./client";
import { run } from "./run";
import { DataError } from "@/data/errors";

export const customers = {
  /** Every customer of the dealership, by name. */
  list: () =>
    run(
      supabase.from("customers").select("id, name, mobile, address, notes, pincode, guardian_relation, guardian_name, dob, aadhaar, pan, alt_mobile, created_at, version")
        .is("deleted_at", null).order("name")
    ),

  /** Change name, mobile, address, notes and the details taken at retail (all optional here). */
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
};
