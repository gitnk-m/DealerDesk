import { supabase } from "./client";
import { run } from "./run";
import { DataError } from "@/data/errors";

const SELECT = `id, customer_id, owner_id, enquiry_id, variant_id, colour, booked_on, expected_delivery_on, status, vehicle_id,
  cancel_reason, cancelled_at, created_at, version,
  customer:customers(name, mobile),
  owner:profiles(full_name),
  variant:variants(name, model:models(id, name, manufacturer:manufacturers(name))),
  vehicle:vehicles!bookings_vehicle_id_dealer_id_fkey(chassis_no, engine_no)`;
// bookings and vehicles point at each other (bookings.vehicle_id and vehicles.booking_id),
// so the embed must name which link to follow.

const flat = ({ customer, owner, variant, vehicle, ...b }) => ({
  ...b,
  customerName: customer?.name ?? "",
  customerMobile: customer?.mobile ?? "",
  ownerName: owner?.fullName ?? "",
  modelId: variant?.model?.id ?? null,
  modelName: variant?.model ? `${variant.model.manufacturer?.name ?? ""} ${variant.model.name}`.trim() : "",
  variantName: variant?.name ?? "",
  chassisNo: vehicle?.chassisNo ?? null,
  engineNo: vehicle?.engineNo ?? null,
});

export const bookings = {
  /** Bookings the user may see (an executive: their own; an admin: everyone's), newest first. */
  async list() {
    const rows = await run(supabase.from("bookings").select(SELECT).is("deleted_at", null).order("created_at", { ascending: false }));
    return rows.map(flat);
  },

  /** Book an open enquiry; optionally block an in-stock vehicle in the same step. Returns the booking id. */
  create: ({ enquiryId, variantId, colour, expectedDeliveryOn = null, vehicleId = null }) =>
    run(
      supabase.rpc("create_booking", {
        p_enquiry_id: enquiryId,
        p_variant_id: variantId,
        p_colour: colour,
        p_expected_delivery_on: expectedDeliveryOn,
        p_vehicle_id: vehicleId,
        p_note: null,
      })
    ),

  block: (bookingId, vehicleId) => run(supabase.rpc("block_vehicle", { p_booking_id: bookingId, p_vehicle_id: vehicleId })),
  release: (bookingId, reason) => run(supabase.rpc("release_vehicle", { p_booking_id: bookingId, p_reason: reason })),
  cancel: (bookingId, reason) => run(supabase.rpc("cancel_booking", { p_booking_id: bookingId, p_reason: reason })),

  async setExpectedDelivery(id, version, date) {
    const rows = await run(supabase.from("bookings").update({ expected_delivery_on: date }).eq("id", id).eq("version", version).select("id"));
    if (!rows?.length) throw new DataError("This booking was changed by someone else. Close this and try again.", { code: "conflict" });
  },
};
