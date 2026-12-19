import { supabase } from "./client";
import { run } from "./run";
import { DataError } from "@/data/errors";

const SELECT = `id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on, status, returned_on, return_reason, returned_by_customer, version,
  vendor:vendors(name),
  variant:variants(name, model:models(id, name, manufacturer:manufacturers(id, name)))`;

/** Flatten the joined names so screens get one plain object per vehicle. */
const flat = ({ vendor, variant, ...v }) => ({
  ...v,
  vendorName: vendor?.name ?? "",
  variantName: variant?.name ?? "",
  modelId: variant?.model?.id ?? null,
  modelName: variant?.model?.name ?? "",
  manufacturerId: variant?.model?.manufacturer?.id ?? null,
  manufacturerName: variant?.model?.manufacturer?.name ?? "",
});

const EDITABLE = { variantId: "variant_id", vendorId: "vendor_id", colour: "colour", chassisNo: "chassis_no", engineNo: "engine_no", receivedOn: "received_on" };
const pick = (input) => Object.fromEntries(Object.entries(EDITABLE).filter(([k]) => k in input).map(([k, col]) => [col, input[k]]));

const duplicateMessage = (e) =>
  e?.code === "23505" ? new DataError("A vehicle with this chassis or engine number is already in stock.", { code: "duplicate" }) : e;

export const vehicles = {
  /** Every vehicle the dealership holds or held (removed ones excluded), newest first. */
  async list() {
    const rows = await run(supabase.from("vehicles").select(SELECT).is("deleted_at", null).order("received_on", { ascending: false }));
    return rows.map(flat);
  },

  /** One delivery from one vendor: all vehicles are saved together, or none are. Admin only. */
  async receive({ dealerId, vendorId, receivedOn, items }) {
    const rows = items.map((i) => ({ dealer_id: dealerId, vendor_id: vendorId, received_on: receivedOn, ...pick(i) }));
    try {
      return await run(supabase.from("vehicles").insert(rows).select("id"));
    } catch (e) {
      throw duplicateMessage(e);
    }
  },

  /** Correct an in-stock vehicle's details. Admin only. */
  async update(id, version, changes) {
    let rows;
    try {
      rows = await run(supabase.from("vehicles").update(pick(changes)).eq("id", id).eq("version", version).select("id"));
    } catch (e) {
      throw duplicateMessage(e);
    }
    if (!rows?.length) throw new DataError("This vehicle was changed by someone else. Close this and try again.", { code: "conflict" });
  },

  /** Admin only, in stock only. Logged. */
  returnToVendor: (id, returnedOn, reason) =>
    run(supabase.rpc("return_vehicle_to_vendor", { p_vehicle_id: id, p_returned_on: returnedOn, p_reason: reason })),

  /** Entered by mistake: Admin only, in stock only. Hidden, not deleted, and logged. */
  remove: (id, reason) => run(supabase.rpc("remove_vehicle", { p_vehicle_id: id, p_reason: reason })),
};
