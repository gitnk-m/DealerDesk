import { supabase } from "./client";
import { run } from "./run";

const SELECT = `id, booking_id, vehicle_id, customer_id, owner_id, invoice_no, retail_date, payment_method, financier_id,
  paperwork_status, insurer, policy_no, insurance_start, registration_no, status, returned_on, return_reason, created_at, version,
  customer:customers(name, mobile),
  owner:profiles(full_name),
  financier:financiers(name),
  vehicle:vehicles(chassis_no, engine_no, colour, variant:variants(name, model:models(name, manufacturer:manufacturers(name))))`;

const flat = ({ customer, owner, financier, vehicle, ...r }) => ({
  ...r,
  customerName: customer?.name ?? "",
  customerMobile: customer?.mobile ?? "",
  ownerName: owner?.fullName ?? "",
  financierName: financier?.name ?? "",
  chassisNo: vehicle?.chassisNo ?? "",
  engineNo: vehicle?.engineNo ?? "",
  colour: vehicle?.colour ?? "",
  modelName: vehicle?.variant?.model ? `${vehicle.variant.model.manufacturer?.name ?? ""} ${vehicle.variant.model.name}`.trim() : "",
  variantName: vehicle?.variant?.name ?? "",
});

export const retails = {
  /** Sales the user may see (an executive: their own; an admin: everyone's), newest first. Returned ones included. */
  async list() {
    const rows = await run(supabase.from("retails").select(SELECT).is("deleted_at", null).order("retail_date", { ascending: false }));
    return rows.map(flat);
  },

  /** A sale's service schedule, with its status (upcoming / due / overdue / done / skipped / cancelled). */
  services: (retailId) =>
    run(
      supabase.from("vehicle_services_view")
        .select("id, seq, name, service_type, due_on, due_after_km, outcome, done_on, km_reading, status")
        .eq("retail_id", retailId).is("deleted_at", null).order("seq")
    ),

  /** Retail a booking that has a vehicle blocked. Returns the retail id. Finance needs a financier. */
  record: (bookingId, { invoiceNo, retailDate, paymentMethod, financierId = null }) =>
    run(
      supabase.rpc("record_retail", {
        p_booking_id: bookingId,
        p_invoice_no: invoiceNo,
        p_retail_date: retailDate,
        p_payment_method: paymentMethod,
        p_financier_id: financierId,
      })
    ),

  saveInsurance: (retailId, { insurer, policyNo, insuranceStart }) =>
    run(supabase.rpc("save_insurance", { p_retail_id: retailId, p_insurer: insurer, p_policy_no: policyNo, p_insurance_start: insuranceStart })),

  saveRegistration: (retailId, registrationNo) =>
    run(supabase.rpc("save_registration", { p_retail_id: retailId, p_registration_no: registrationNo })),

  /** Admin only: the customer gave the bike back. It returns to stock; pending services are cancelled. */
  returnFromCustomer: (retailId, returnedOn, reason) =>
    run(supabase.rpc("return_retail", { p_retail_id: retailId, p_returned_on: returnedOn, p_reason: reason })),
};
